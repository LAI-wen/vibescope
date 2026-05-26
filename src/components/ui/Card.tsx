import { cn } from "../../lib/cn";

type CardProps = {
  children: React.ReactNode;
  className?: string;
  glow?: boolean;
};

export function Card({ children, className, glow }: CardProps) {
  return (
    <div
      className={cn(
        "relative rounded-2xl border bg-white/[0.03] p-5 backdrop-blur-sm transition-all duration-300",
        "border-white/[0.07]",
        glow && "shadow-[0_0_30px_-10px_rgba(0,229,204,0.15)] border-[#00e5cc]/20",
        className
      )}
    >
      {children}
    </div>
  );
}
