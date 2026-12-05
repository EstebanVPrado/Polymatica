import { Button } from '@/components/ui/button';
import { ArrowRight, FlaskConical, NotebookPen, PenLine } from 'lucide-react';
import { RequestForm } from './request-form';

const columns = [
  {
    icon: PenLine,
    title: 'Like Cursor, but for scientific writing.',
    caption: 'Highlight a passage. Ask beside the draft. Keep the edits you want.',
  },
  {
    icon: NotebookPen,
    title: 'Like Notion, but for scientific notes.',
    caption: 'Nested pages. One project per line of work. Markdown you keep.',
  },
  {
    icon: FlaskConical,
    title: 'Like Claude, but for science research.',
    caption:
      'Your sources on the prompt. The literature one search away. The result saved as a file.',
  },
];

export default function HomePage() {
  return (
    <main className="flex-1">
      <section className="py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="lg:grid lg:grid-cols-12 lg:items-center lg:gap-12">
            <div className="sm:text-center md:mx-auto md:max-w-2xl lg:col-span-5 lg:mx-0 lg:text-left">
              <img
                src="/icon.png"
                alt="Polymatica app icon"
                className="mx-auto mb-6 h-24 w-24 rounded-[1.5rem] shadow-lg ring-1 ring-black/10 lg:mx-0"
              />
              <h1 className="text-4xl font-bold tracking-tight text-gray-900 sm:text-5xl md:text-6xl">
                Polymatica
                <span className="mt-2 block text-3xl text-orange-500 sm:text-4xl md:text-5xl">
                  Local-first workspace for AI Research
                </span>
              </h1>
              <div className="mt-8 sm:mx-auto sm:max-w-lg sm:text-center lg:mx-0 lg:text-left">
                <Button
                  asChild
                  size="lg"
                  variant="outline"
                  className="rounded-full text-lg"
                >
                  <a href="#request">
                    Request a build
                    <ArrowRight className="ml-2 h-5 w-5" />
                  </a>
                </Button>
              </div>
            </div>
            <div className="relative mt-12 min-w-0 sm:mx-auto sm:max-w-lg lg:col-span-7 lg:mx-0 lg:mt-0 lg:max-w-none">
              <img
                src="/workspace.png"
                alt="The Polymatica canvas with a note open and a chat beside it"
                className="h-auto w-full max-w-full rounded-lg shadow-lg ring-1 ring-black/10"
              />
            </div>
          </div>
        </div>
      </section>

      <section className="w-full bg-white py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="lg:grid lg:grid-cols-3 lg:gap-8">
            {columns.map((column, index) => (
              <div
                key={column.title}
                className={`text-center ${index === 0 ? '' : 'mt-10 lg:mt-0'}`}
              >
                <column.icon className="mx-auto h-12 w-12 text-orange-500" aria-hidden />
                <h2 className="mt-4 text-lg font-medium text-gray-900">
                  {column.title}
                </h2>
                <p className="mt-2 text-sm text-gray-500">{column.caption}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="request" className="bg-gray-50 py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <h2 className="text-3xl font-bold text-gray-900 sm:text-4xl">
            Request a build
          </h2>
          <p className="mt-3 max-w-3xl text-lg text-gray-500">
            Polymatica is a private macOS build. Send a request and we reply
            with a download link.
          </p>
          <p className="mt-3 max-w-3xl text-lg text-gray-500">
            The build is unsigned. The reply includes the one install step.
          </p>
          <RequestForm />
        </div>
      </section>

      <footer className="border-t border-gray-200">
        <p className="mx-auto max-w-7xl px-4 py-6 text-sm text-gray-500 sm:px-6 lg:px-8">
          Polymatica
          <span className="px-2" aria-hidden>
            ·
          </span>
          <a href="mailto:devs@polymatica.com" className="hover:text-gray-900">
            devs@polymatica.com
          </a>
          <span className="px-2" aria-hidden>
            ·
          </span>
          © 2026
        </p>
      </footer>
    </main>
  );
}
