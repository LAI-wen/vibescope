import { motion, AnimatePresence } from "framer-motion";
import { CheckSquare2, Square, ListChecks } from "lucide-react";
import { Card } from "../ui/Card";
import type { NextStep } from "../../types/session";

type NextStepsCardProps = {
  steps: NextStep[];
  sessionId: string;
  onToggle: (sessionId: string, stepId: string) => void;
};

export function NextStepsCard({ steps, sessionId, onToggle }: NextStepsCardProps) {
  const doneCount = steps.filter((s) => s.done).length;
  const progress = steps.length > 0 ? (doneCount / steps.length) * 100 : 0;

  return (
    <Card>
      <div className="flex items-center gap-2 mb-4">
        <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-sky-500/10 border border-sky-500/20">
          <ListChecks size={13} className="text-sky-400" />
        </div>
        <h2
          className="text-[11px] font-bold uppercase tracking-[0.18em] text-zinc-500"
          style={{ fontFamily: "Syne, sans-serif" }}
        >
          Next Steps
        </h2>
        <div className="ml-auto flex items-center gap-3">
          <span className="text-[10px] font-mono text-zinc-600">
            {doneCount}/{steps.length}
          </span>
          <div className="w-20 h-1 rounded-full bg-white/10 overflow-hidden">
            <motion.div
              className="h-full rounded-full bg-sky-400"
              initial={{ width: 0 }}
              animate={{ width: `${progress}%` }}
              transition={{ duration: 0.4, ease: "easeOut" }}
            />
          </div>
        </div>
      </div>

      <ul className="space-y-1">
        {steps.map((step, i) => (
          <motion.li
            key={step.id}
            initial={{ opacity: 0, x: -8 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: i * 0.05, duration: 0.25 }}
          >
            <button
              className="group flex w-full items-start gap-3 rounded-xl px-2 py-2 text-left transition-colors hover:bg-white/[0.04]"
              onClick={() => onToggle(sessionId, step.id)}
            >
              <span className="mt-0.5 shrink-0 transition-colors text-zinc-600 group-hover:text-sky-400">
                <AnimatePresence mode="wait">
                  {step.done ? (
                    <motion.span
                      key="checked"
                      initial={{ scale: 0.5, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      exit={{ scale: 0.5, opacity: 0 }}
                      transition={{ duration: 0.15 }}
                    >
                      <CheckSquare2 size={15} className="text-sky-400" />
                    </motion.span>
                  ) : (
                    <motion.span
                      key="unchecked"
                      initial={{ scale: 0.5, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      exit={{ scale: 0.5, opacity: 0 }}
                      transition={{ duration: 0.15 }}
                    >
                      <Square size={15} />
                    </motion.span>
                  )}
                </AnimatePresence>
              </span>
              <span
                className={`text-[13px] leading-relaxed transition-all ${
                  step.done
                    ? "line-through text-zinc-700"
                    : "text-zinc-300 group-hover:text-zinc-200"
                }`}
              >
                {step.text}
              </span>
            </button>
          </motion.li>
        ))}
      </ul>
    </Card>
  );
}
