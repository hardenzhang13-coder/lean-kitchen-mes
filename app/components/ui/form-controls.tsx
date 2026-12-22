"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ComponentProps,
  type FocusEvent,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { Input as BaseInput } from "@/components/ui/input";
import { Textarea as BaseTextarea } from "@/components/ui/textarea";
import { cn } from "@/lib/shared/utils";

/**
 * 业务表单输入框统一入口。
 *
 * 内部业务字段默认关闭浏览器历史、自动填充、拼写检查和自动纠错；
 * 登录页等确有需要的场景可在调用处显式覆盖 autoComplete。
 */
export function Input({
  autoComplete = "off",
  autoCorrect = "off",
  autoCapitalize = "none",
  spellCheck = false,
  className,
  ...props
}: ComponentProps<typeof BaseInput>) {
  return (
    <BaseInput
      autoComplete={autoComplete}
      autoCorrect={autoCorrect}
      autoCapitalize={autoCapitalize}
      spellCheck={spellCheck}
      className={cn("skeu-input", className)}
      {...props}
    />
  );
}

export function Textarea({
  autoComplete = "off",
  autoCorrect = "off",
  autoCapitalize = "none",
  spellCheck = false,
  className,
  ...props
}: ComponentProps<typeof BaseTextarea>) {
  return (
    <BaseTextarea
      autoComplete={autoComplete}
      autoCorrect={autoCorrect}
      autoCapitalize={autoCapitalize}
      spellCheck={spellCheck}
      className={cn("skeu-input", className)}
      {...props}
    />
  );
}

const STEP_KEYS = new Set([
  "ArrowUp",
  "ArrowDown",
  "PageUp",
  "PageDown",
]);

export type BusinessNumberInputProps = Omit<
  ComponentProps<typeof BaseInput>,
  "type"
>;

/**
 * 业务数字输入：只允许手动录入，不响应浏览器或键盘步进。
 * 原生 Spinner 与鼠标滚轮由基础 Input 统一禁用。
 */
export function BusinessNumberInput({
  inputMode = "decimal",
  onKeyDown,
  ...props
}: BusinessNumberInputProps) {
  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (STEP_KEYS.has(event.key)) {
      event.preventDefault();
      return;
    }
    onKeyDown?.(event);
  };

  return (
    <Input
      {...props}
      type="number"
      inputMode={inputMode}
      onKeyDown={handleKeyDown}
    />
  );
}

export function sanitizeDecimalInput(raw: string): string {
  const cleaned = raw.replace(/[^\d.]/g, "");
  const dotIndex = cleaned.indexOf(".");
  if (dotIndex === -1) return cleaned;
  return `${cleaned.slice(0, dotIndex + 1)}${cleaned.slice(dotIndex + 1).replaceAll(".", "")}`;
}

function formatNumericInputValue(value: number): string {
  return !Number.isFinite(value) || value === 0 ? "" : String(value);
}

export type BusinessNumberInputWithSuffixProps = Omit<
  BusinessNumberInputProps,
  "value" | "onChange"
> & {
  value: number;
  onValueChange: (value: number) => void;
  suffix?: ReactNode;
  inputClassName?: string;
  inputRef?: (node: HTMLInputElement | null) => void;
  invalid?: boolean;
};

/**
 * 可清空的业务数字输入：0 与空值都显示为空，聚焦后不会因父组件回写 0 而无法清除。
 * suffix 用于“元”等字段单位，数值本体保持右对齐和等宽数字。
 */
export function BusinessNumberInputWithSuffix({
  value,
  onValueChange,
  suffix,
  className,
  inputClassName,
  inputRef: externalRef,
  invalid = false,
  onFocus,
  onBlur,
  ...props
}: BusinessNumberInputWithSuffixProps) {
  const localRef = useRef<HTMLInputElement | null>(null);
  const [text, setText] = useState(() => formatNumericInputValue(value));

  const assignRef = useCallback(
    (node: HTMLInputElement | null) => {
      localRef.current = node;
      externalRef?.(node);
    },
    [externalRef]
  );

  useEffect(() => {
    if (document.activeElement !== localRef.current) {
      setText(formatNumericInputValue(value));
    }
  }, [value]);

  return (
    <div
      data-invalid={invalid || undefined}
      className={cn(
        "flex min-w-0 items-center overflow-hidden rounded-md border border-skeu-border-strong bg-white shadow-[var(--sk-inset)] focus-within:border-[var(--sk-focus)]",
        invalid && "border-destructive focus-within:border-destructive",
        className
      )}
    >
      <Input
        {...props}
        ref={assignRef}
        type="text"
        inputMode="decimal"
        aria-invalid={invalid || undefined}
        value={text}
        onFocus={(event) => {
          localRef.current = event.currentTarget;
          onFocus?.(event);
        }}
        onBlur={(event) => {
          onBlur?.(event);
        }}
        onChange={(event) => {
          const next = sanitizeDecimalInput(event.target.value);
          setText(next);
          if (next === "" || next === ".") {
            onValueChange(0);
            return;
          }
          const parsed = Number(next);
          onValueChange(Number.isFinite(parsed) ? parsed : 0);
        }}
        style={{ textAlign: "right" }}
        className={cn(
          "h-full min-w-0 flex-1 border-0 bg-transparent px-2.5 text-right tabular-nums shadow-none focus-visible:ring-0",
          inputClassName
        )}
      />
      {suffix ? (
        <span className="pointer-events-none flex h-full shrink-0 items-center border-l border-skeu-border bg-muted/40 px-2 text-xs text-muted-foreground">
          {suffix}
        </span>
      ) : null}
    </div>
  );
}

export type BusinessFieldInputProps = Omit<
  ComponentProps<typeof BaseInput>,
  "type"
> & {
  numeric?: boolean;
  /** 聚焦时隐藏示例占位，失焦且为空时恢复。 */
  hidePlaceholderOnFocus?: boolean;
};

export function BusinessFieldInput({
  numeric = false,
  hidePlaceholderOnFocus = false,
  placeholder,
  onFocus,
  onBlur,
  ...props
}: BusinessFieldInputProps) {
  const [focused, setFocused] = useState(false);

  const handleFocus = (event: FocusEvent<HTMLInputElement>) => {
    setFocused(true);
    onFocus?.(event);
  };

  const handleBlur = (event: FocusEvent<HTMLInputElement>) => {
    setFocused(false);
    onBlur?.(event);
  };

  const inputProps = {
    ...props,
    placeholder: hidePlaceholderOnFocus && focused ? "" : placeholder,
    onFocus: handleFocus,
    onBlur: handleBlur,
  };

  if (numeric) {
    return <BusinessNumberInput {...inputProps} />;
  }

  return <Input {...inputProps} />;
}

export type ReadOnlyValueProps = {
  value: ReactNode;
  numeric?: boolean;
  emphasis?: boolean;
  emptyText?: ReactNode;
  className?: string;
};

/**
 * 业务只读值：不复用禁用输入框，避免浏览器自动降低文字透明度。
 */
export function ReadOnlyValue({
  value,
  numeric = false,
  emphasis = false,
  emptyText = "",
  className,
}: ReadOnlyValueProps) {
  const isEmpty = value == null || value === "";

  return (
    <div
      className={cn(
        "flex min-h-11 items-center rounded-md bg-muted px-4 text-foreground",
        !isEmpty && numeric && "font-semibold tabular-nums",
        !isEmpty && emphasis && "font-semibold text-primary",
        isEmpty && "font-normal text-muted-foreground",
        className
      )}
    >
      {isEmpty ? emptyText : value}
    </div>
  );
}
