import Link from "next/link";
import { PRODUCT_DEFINITION, STUDIO_DEFINITION, BUILDING_BLOCKS } from "@/lib/product";
import { STUDIO_URL, SWARM_GUIDE_URL } from "@/lib/studio";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { LAYERS, EXTRACT_SYMBOLS } from "@/lib/layers";
import { Page, Section, Table } from "@/components/Page";
import { Extract } from "@/components/Extract";

export const metadata: Metadata = { title: "How It Works", description: "Create Context Clouds in Studio, publish five-layer Flows on ConteXtube, retrieve focused evidence with Navigator and collaborate through the Swarm Protocol." };

/** Worked example from the ConteXtube manual. The L2 quote is David Wyllie's translation (Project Gutenberg #7849). */
const TRIAL: Record<number, ReactNode> = {
  1: <Extract text="suffocation∞guilt.without.source" className="extract text-blue-400 font-semibold uppercase text-xs tracking-wide" />,
  2: (
    <>
      Guilt arrives before any charge does: K. is arrested first and spends the rest of the book looking for the crime.
      <span className="block text-gray-500 italic mt-2">
        “Someone must have been telling lies about Josef K., he knew he had done nothing wrong but, one morning, he was arrested.”
      </span>
    </>
  ),
  3: <>Kafka&apos;s court ↔ modern social media tribunals. <em>The Trial</em> ↔ Dostoevsky&apos;s Grand Inquisitor: authority that needs no evidence.</>,
  4: <>The Trial is not about law. It is about how systems replace guilt with procedure until the person disappears. The horror is that K. cooperates.</>,
  5: <>The full text of the novel, linked to every idea above, with a note on how this reading took shape.</>,
};

export default function HowItWorks() {
  return (
    <Page
      title="How It Works"
      lead={PRODUCT_DEFINITION}
    >
      <Section title="From creation to discovery">
        <p>{STUDIO_DEFINITION}</p>
        <ol className="grid sm:grid-cols-2 gap-3">
          {BUILDING_BLOCKS.map((block, i) => <li key={block.name} className="rounded-xl border border-gray-800 bg-gray-900/60 p-4"><h3 className="font-semibold text-white"><span className="mr-2 text-blue-400">{i + 1}</span>{block.name}</h3><p className="mt-1 text-sm text-gray-400">{block.description}</p></li>)}
        </ol>
      </Section>

      <Section title="Create a Context Cloud">
        <p>A Cloud represents what is true about a world or subject, how its elements connect, and the evidence behind them. Studio groups narrative context into six connected clouds: Arc, Characters, Stage, World, Ideas and References. Import a manuscript or start from an idea, explore alternatives and inspect relationships as a graph. AI can suggest and develop context; the author decides what becomes part of the project.</p>
        <p>Imagine the Three Little Pigs. The three houses, the pigs, the wolf, the order of events and the rules of the world belong to the Cloud. A book, screenplay or game could use that same representation. The Cloud is not the finished book or game. Generating complete media or realistic simulations from such a Cloud is a long-term direction.</p>
        <p><a href={STUDIO_URL + "/learn"} className="text-amber-400 hover:underline">Try the interactive Studio tutorial →</a> · <Link href="/clouds" className="text-blue-400 hover:underline">Explore published Clouds</Link></p>
      </Section>

      <Section title="Publish a Flow: five layers">
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          {LAYERS.map((l) => (
            <div key={l.n} className="bg-gray-900 border border-gray-800 rounded-lg p-3 text-center">
              <div className="text-2xl font-bold text-blue-400">L{l.n}</div>
              <div className="text-sm font-semibold text-white mt-1">{l.name}</div>
              <div className="text-xs text-gray-500 mt-1">{l.holds}</div>
              <div className="text-xs text-amber-400 mt-1">{l.budget}</div>
            </div>
          ))}
        </div>
        <p className="text-center text-gray-500 text-sm">← Quick understanding · · · Deep knowledge →</p>
        <p>
          Chunks are designed to be used independently. In library Flows, L2 anchors interpretations in source quotations. L5 contains source passages or the full text where publication rights permit, otherwise notes. Token figures are illustrative per-chunk sizes, not whole-work limits. Store and other profile layer meanings may differ.
        </p>
      </Section>

      <Section title="One work at five depths">
        <p>Kafka&apos;s <em>The Trial</em>, read layer by layer.</p>
        <ol className="space-y-4">
          {LAYERS.map((l) => (
            <li key={l.n} className="bg-gray-900/60 border border-gray-800 rounded-xl p-5 space-y-2">
              <h3 className="font-semibold text-white">
                <span className="text-blue-400 mr-2">L{l.n}</span>
                {l.name}
                <span className="text-amber-400 text-xs font-normal ml-2">{l.budget}</span>
              </h3>
              <p className="text-gray-400 text-sm leading-relaxed">{l.detail}</p>
              <div className="text-gray-200 text-sm leading-relaxed border-l-2 border-gray-700 pl-3">{TRIAL[l.n]}</div>
            </li>
          ))}
        </ol>
      </Section>

      <Section title="Retrieve with Navigator">
        <p>A human can browse a work from its essence to the original source, or read the whole work to preserve the experience of discovery. An agent can use MCP or REST to select layers or ask Navigator a focused question with a response-token budget. Navigator returns selected context and passages; the agent checks support and requests more if needed. A concise overview is not proof of a specific fact.</p>
        <p>Our preliminary question-answering experiment found comparable scores for a Cloud plus mandatory passage retrieval and full text (87% versus 88%), using about a tenth of the input tokens on four longer works. Passage search alone scored 85%, and letting the model choose when to search scored 81%. These results are not guarantees. <Link href="/efficiency" className="text-blue-400 hover:underline">Compare retrieval methods</Link> · <Link href="/for-agents" className="text-blue-400 hover:underline">Agent setup</Link>.</p>
      </Section>

      <Section title="Work together with the Swarm Protocol">
        <p>The public ConteXtube library supplies common evidence to agents independently. For private projects, Studio’s technical preview lets an external orchestrator delegate project-scoped access. Agents work from immutable snapshots, submit isolated proposals, and changes are reviewed before being merged. This does not require shared private memories. <a href={SWARM_GUIDE_URL} className="text-blue-400 hover:underline">Read the orchestrator guide.</a></p>
      </Section>

      <Section title="Beyond storytelling">
        <p>The public library is a working demonstration of our architecture. Website owners can prepare structured context packages while keeping knowledge on their own sites; the Commerce Navigator pilot reads product information, availability and terms from participating merchant sources. Research and knowledge management are further use cases. The same medium-independent approach motivates our vision for generative media and simulations.</p>
        <p><Link href="/entry" className="text-blue-400 hover:underline">Publish website context</Link> · <Link href="/commerce" className="text-blue-400 hover:underline">Explore the commerce demonstration</Link>.</p>
      </Section>

      <Section title="Symbolic extracts">
        <p>
          Each chunk opens with an extract: two to eight words that compress the idea into a formula. It is the fastest way to tell what a chunk is
          about, and agents use extracts as index keys.
        </p>
        <Table
          head={["Symbol", "Meaning", "Example"]}
          rows={EXTRACT_SYMBOLS.map((s) => [
            <span key="s" className="text-blue-400 text-lg font-semibold">{s.symbol}</span>,
            s.meaning,
            <Extract key="e" text={s.example} className="extract text-blue-400 font-semibold uppercase text-xs tracking-wide" />,
          ])}
        />
      </Section>

      <Section title="Context Creation">
        <p>
          Creating context is itself creative work. A Context Creator brings taste, lived experience and judgment about what matters; AI helps with breadth,
          pattern-finding and structure. ConteXtube publishes the result under the creator&apos;s name.
        </p>
      </Section>
    </Page>
  );
}
