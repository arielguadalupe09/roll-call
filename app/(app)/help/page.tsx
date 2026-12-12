import type { Metadata } from "next";
import { Fragment } from "react";
import Button from "@/app/_components/button";
import { Card, CardHeader } from "@/app/_components/card";
import { PageHeader } from "@/app/_components/page-header";
import { TUTORIAL_GROUPS } from "./tutorials";
import { titleCase } from "@/lib/title-case";

export const metadata: Metadata = { title: "Help | GAINS" };

// **bold** is the only markup the tutorial text uses.
function RichText({ text }: { text: string }) {
  return text.split("**").map((part, i) =>
    i % 2 === 1 ? (
      <strong key={i} className="font-semibold text-ink">
        {part}
      </strong>
    ) : (
      <Fragment key={i}>{part}</Fragment>
    ),
  );
}

export default function HelpPage() {
  return (
    <div className="px-4 pt-4 pb-6 sm:px-8 sm:pt-5 sm:pb-10">
      <div className="mx-auto max-w-4xl">
        <PageHeader title="Help" />
        <p className="mt-1 text-muted">
          Step-by-step guides with short videos. New here? Follow “Getting started” from top to bottom.
        </p>

        <nav aria-label="Tutorials" className="mt-6 grid gap-6 rounded-[14px] border border-line/70 bg-card p-5 shadow-card sm:grid-cols-2 lg:grid-cols-4">
          {TUTORIAL_GROUPS.map((group) => (
            <div key={group.title}>
              <p className="text-xs font-semibold text-muted">{titleCase(group.title)}</p>
              <ul className="mt-1">
                {group.tutorials.map((t) => (
                  <li key={t.id}>
                    <a
                      href={`#${t.id}`}
                      className="block py-1.5 text-sm font-medium text-slate underline-offset-2 hover:text-navy hover:underline"
                    >
                      {titleCase(t.title)}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>

        {TUTORIAL_GROUPS.map((group) => (
          <section key={group.title} className="mt-10">
            <p className="text-xl font-semibold text-ink">{titleCase(group.title)}</p>
            <div className="mt-3 flex flex-col gap-4">
              {group.tutorials.map((t) => (
                // scroll-mt clears the sticky top bar + class menu.
                <article key={t.id} id={t.id} className="scroll-mt-32">
                  <Card>
                    <CardHeader
                      title={t.title}
                      subtitle={t.summary}
                      actions={
                        t.link && (
                          <Button href={t.link.href} variant="secondary" size="sm">
                            {t.link.label}
                          </Button>
                        )
                      }
                    />
                    {t.video && (
                      <details className="group mb-4">
                        <summary className="inline-flex cursor-pointer list-none items-center gap-2 rounded-lg bg-navy px-3 py-1.5 text-xs font-medium text-card hover:brightness-110 [&::-webkit-details-marker]:hidden">
                          <svg width="10" height="10" viewBox="0 0 10 10" fill="currentColor" aria-hidden="true">
                            <path d="M1.5 0.5v9l8-4.5z" />
                          </svg>
                          <span className="group-open:hidden">Watch video ({t.video.length})</span>
                          <span className="hidden group-open:inline">Hide video</span>
                        </summary>
                        {/* preload="none": nothing downloads until Play. Captions are burned in. */}
                        <video
                          controls
                          playsInline
                          preload="none"
                          aria-label={`${t.title} video`}
                          poster={`/tutorials/${t.video.file}.jpg`}
                          src={`/tutorials/${t.video.file}.mp4${t.video.start ? `#t=${t.video.start}` : ""}`}
                          className="mt-3 aspect-video w-full rounded-[14px] border border-line bg-navy"
                        />
                      </details>
                    )}
                    <ol className="flex flex-col gap-3">
                      {t.steps.map((step, i) => (
                        <li key={i} className="flex gap-3 text-sm leading-6 text-ink/80">
                          <span
                            aria-hidden="true"
                            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-navy text-xs font-semibold text-card"
                          >
                            {i + 1}
                          </span>
                          <span className="min-w-0">
                            <RichText text={step} />
                          </span>
                        </li>
                      ))}
                    </ol>
                    {t.tips && (
                      <div className="mt-4 rounded-[14px] bg-slate-light/60 px-4 py-3 text-sm leading-6 text-ink/80">
                        <p className="font-semibold text-ink">Good to know</p>
                        <ul className="mt-1 flex list-disc flex-col gap-1 pl-5">
                          {t.tips.map((tip, i) => (
                            <li key={i}>
                              <RichText text={tip} />
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </Card>
                </article>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
