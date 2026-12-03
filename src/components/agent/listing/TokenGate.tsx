import { useState } from "react";
import { agentApi, AgentApiError } from "@/lib/agent/listing-api";
import { cardClass, Field, inputClass, PrimaryButton } from "./ui";
import { cn } from "@/lib/utils";

/** Asks for the agent token and checks it against the API before handing it on. */
export function TokenGate({ notice, onToken }: { notice?: string; onToken: (token: string) => void }) {
  const [value, setValue] = useState("");
  const [error, setError] = useState(notice ?? "");
  const [busy, setBusy] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const token = value.trim();
    if (!token || busy) return;
    setBusy(true);
    setError("");
    try {
      await agentApi.check(token);
      onToken(token);
    } catch (err) {
      setError(err instanceof AgentApiError ? err.message : "連線失敗，請再試。");
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className={cn(cardClass, "mx-auto w-full max-w-[420px] space-y-4")}>
      <h2 className="text-[18px] font-semibold">代理登入</h2>
      <Field label="代理密碼">
        <input
          type="password"
          autoComplete="off"
          spellCheck={false}
          autoFocus
          value={value}
          onChange={(event) => setValue(event.target.value)}
          className={inputClass}
        />
      </Field>
      {error && (
        <p role="alert" className="text-[13px] text-[#b3261e]">
          {error}
        </p>
      )}
      <PrimaryButton type="submit" disabled={!value.trim() || busy}>
        {busy ? "核對中…" : "登入"}
      </PrimaryButton>
      <p className="text-[12px] leading-5 text-[#70757a]">只保存在此分頁，關閉分頁後需要重新輸入。</p>
    </form>
  );
}
