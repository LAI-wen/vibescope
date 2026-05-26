import { useState } from "react";
import { motion } from "framer-motion";
import { Loader2, Zap, MessageSquare, Bot, GitBranch } from "lucide-react";
import { cn } from "../../lib/cn";

type SessionInputFormProps = {
  onAnalyze: (data: {
    prompt: string;
    aiResponse: string;
    diff: string;
  }) => Promise<void>;
};

type FieldKey = "prompt" | "aiResponse" | "diff";

const fields: {
  key: FieldKey;
  label: string;
  placeholder: string;
  icon: React.ReactNode;
  mono?: boolean;
}[] = [
  {
    key: "prompt",
    label: "Your Prompt",
    placeholder: "請幫我新增雙欄 layout block，支援巢狀拖曳，並確保 block 不能拖入自身的 column...",
    icon: <MessageSquare size={13} className="text-[#00e5cc]" />,
  },
  {
    key: "aiResponse",
    label: "AI Response",
    placeholder: "I'll create a new LayoutBlock component that supports two columns with nested drag-and-drop...",
    icon: <Bot size={13} className="text-violet-400" />,
  },
  {
    key: "diff",
    label: "Git Diff / Error Log",
    placeholder: `+ const LayoutBlock = ({ columns }) => {\n- old drag handler\n+ new nested drop handler\n\nOr paste console errors / build errors here...`,
    icon: <GitBranch size={13} className="text-amber-400" />,
    mono: true,
  },
];

export function SessionInputForm({ onAnalyze }: SessionInputFormProps) {
  const [values, setValues] = useState<Record<FieldKey, string>>({
    prompt: "",
    aiResponse: "",
    diff: "",
  });
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!values.prompt.trim()) return;
    setLoading(true);
    try {
      await onAnalyze(values);
    } finally {
      setLoading(false);
    }
  }

  return (
    <motion.form
      onSubmit={handleSubmit}
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
      className="mx-auto max-w-2xl space-y-5"
    >
      <div className="mb-8">
        <h1
          className="text-3xl font-bold text-zinc-100 mb-1 tracking-tight"
          style={{ fontFamily: "Syne, sans-serif" }}
        >
          New Session
        </h1>
        <p className="text-sm text-zinc-600">
          Paste your prompt, AI response, and diff — get a full analysis.
        </p>
      </div>

      {fields.map((field, i) => (
        <motion.div
          key={field.key}
          className="space-y-1.5"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: i * 0.07, duration: 0.3 }}
        >
          <label className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.15em] text-zinc-500">
            {field.icon}
            {field.label}
          </label>
          <textarea
            value={values[field.key]}
            onChange={(e) =>
              setValues((v) => ({ ...v, [field.key]: e.target.value }))
            }
            placeholder={field.placeholder}
            className={cn(
              "w-full h-28 rounded-xl border border-white/[0.07] bg-white/[0.03]",
              "px-4 py-3 text-[13px] text-zinc-300 placeholder:text-zinc-700",
              "focus:outline-none focus:border-white/[0.14] focus:bg-white/[0.05]",
              "resize-none transition-all duration-200",
              field.mono && "font-mono text-[12px]"
            )}
            style={field.mono ? { fontFamily: "JetBrains Mono, monospace" } : undefined}
          />
        </motion.div>
      ))}

      <motion.button
        type="submit"
        disabled={loading || !values.prompt.trim()}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.25, duration: 0.3 }}
        whileHover={{ scale: 1.01 }}
        whileTap={{ scale: 0.98 }}
        className={cn(
          "w-full flex items-center justify-center gap-2",
          "rounded-xl px-6 py-3 text-[14px] font-semibold tracking-wide",
          "bg-[#00e5cc] text-black transition-all",
          "hover:bg-[#00f5da] shadow-[0_0_24px_-4px_rgba(0,229,204,0.4)]",
          "disabled:opacity-30 disabled:cursor-not-allowed disabled:scale-100 disabled:shadow-none"
        )}
        style={{ fontFamily: "Syne, sans-serif" }}
      >
        {loading ? (
          <>
            <Loader2 size={15} className="animate-spin" />
            Analyzing...
          </>
        ) : (
          <>
            <Zap size={15} />
            Analyze Session
          </>
        )}
      </motion.button>
    </motion.form>
  );
}
