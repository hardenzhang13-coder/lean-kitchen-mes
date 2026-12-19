import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { getUserFromRequest, logOperation } from "@/lib/server/api-auth";
import { createAgentMcpServer } from "@/lib/server/agent-tools";
import { logger } from "@/lib/server/logger";
import { getAgentPermissionCodes, getAuthorizationContext } from "@/lib/server/authorization";

/**
 * KMES 的 Agent 对外接入端点（MCP over Streamable HTTP）。
 *
 * - 机器令牌只在 /api/agent/* 前缀下生效，由 proxy.ts 校验并注入身份头；
 *   本路由不自行解析令牌，避免出现第二套鉴权路径。
 * - 身份缺失时直接 401：这是兜底，正常链路已在 proxy 层拦截。
 * - 无状态模式：每个请求新建 server + transport，不跨请求保持会话，
 *   以适配多实例部署。
 */

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest): Promise<Response> {
  const user = getUserFromRequest(req);
  if (!user) {
    return NextResponse.json(
      {
        success: false,
        error: "Agent 请求未通过身份校验",
        code: "AGENT_UNAUTHENTICATED",
      },
      { status: 401 }
    );
  }

  const credentialId = Number(req.headers.get("x-agent-credential-id"));
  const rawCredentialName = req.headers.get("x-agent-credential-name");
  const credentialName = rawCredentialName ? decodeURIComponent(rawCredentialName) : null;
  const agentTag = credentialName ? `[Agent: ${credentialName} #${credentialId}]` : `[Agent: #${credentialId}]`;
  const [context, permissionCodes] = await Promise.all([
    getAuthorizationContext(user.userId),
    credentialId > 0 ? getAgentPermissionCodes(user.userId, credentialId) : Promise.resolve([]),
  ]);
  if (!context || permissionCodes.length === 0) {
    return NextResponse.json(
      {
        success: false,
        error: "Agent 令牌没有可用权限",
        code: "AGENT_FORBIDDEN",
      },
      { status: 403 }
    );
  }

  const server = createAgentMcpServer({
    userId: user.userId,
    username: user.username,
    role: user.role,
    permissionCodes,
    storeScopeMode: context.storeScopeMode,
    storeIds: context.storeIds,
    // Agent 的写入记在令牌绑定用户名下：与人工操作走同一个 logOperation
    logOperation: (entry) =>
      logOperation(req, {
        ...entry,
        description: entry.description ? `${entry.description} ${agentTag}` : agentTag,
      }),
  });

  const transport = new WebStandardStreamableHTTPServerTransport();

  try {
    await server.connect(transport);
    return await transport.handleRequest(req);
  } catch (err) {
    logger.error({ err, userId: user.userId }, "Agent MCP 请求处理失败");
    return NextResponse.json(
      {
        success: false,
        error: "Agent 接口处理失败",
        code: "AGENT_INTERNAL_ERROR",
      },
      { status: 500 }
    );
  }
}

/** 无状态模式下不支持 GET（SSE 长连接）与 DELETE（结束会话）。 */
function methodNotAllowed() {
  return NextResponse.json(
    {
      jsonrpc: "2.0",
      error: { code: -32000, message: "Method not allowed." },
      id: null,
    },
    { status: 405 }
  );
}

export async function GET(): Promise<Response> {
  return methodNotAllowed();
}

export async function DELETE(): Promise<Response> {
  return methodNotAllowed();
}
