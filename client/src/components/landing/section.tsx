import type { ReactNode } from "react";

export function Section({
  id,
  title,
  muted,
  children,
}: {
  id: string;
  title: string;
  muted?: string;
  children: ReactNode;
}) {
  return (
    <section id={id} className="scroll-mt-16 border-t border-border">
      <div className="px-5 pt-14 sm:px-10 sm:pt-20">
        <h2 className="max-w-3xl text-balance text-3xl font-normal leading-tight tracking-tight sm:text-[2.6rem]">
          {title}{" "}
          {muted && <span className="text-muted-foreground">{muted}</span>}
        </h2>
      </div>
      <div className="px-5 pb-14 pt-10 sm:px-10 sm:pb-20">{children}</div>
    </section>
  );
}
