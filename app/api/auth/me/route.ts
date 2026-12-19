import { getCurrentUser } from "@/lib/server/session";
import { success, unauthorized } from "@/lib/server/api-response";
import { getAuthorizationContext } from "@/lib/server/authorization";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return unauthorized();
  }
  const authorization = await getAuthorizationContext(user.userId);
  return success({
    user: {
      id: user.userId,
      username: user.username,
      name: user.name,
      role: user.role,
    },
    permissions: authorization ? Array.from(authorization.permissions) : [],
    storeScope: authorization
      ? { mode: authorization.storeScopeMode, storeIds: authorization.storeIds }
      : { mode: "all", storeIds: [] },
  });
}
