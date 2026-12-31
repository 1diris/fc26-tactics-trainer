import { createFileRoute } from "@tanstack/react-router";
import { ChevronDown } from "lucide-react";
import { clubIdentity } from "@/lib/club-identity";

/**
 * Temporary preview only: shows what an FC 27 career would look like with the
 * EA-official FC 27 ratings file. Not connected to the database, and removed
 * once the owner decides.
 */
export const Route = createFileRoute("/fc27-example")({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { title: "FC 27 example — Career Chronicles" },
      { name: "description", content: "A preview of how an FC 27 career would look in the app." },
      { property: "og:title", content: "FC 27 example — Career Chronicles" },
      { property: "og:description", content: "A preview of how an FC 27 career would look in the app." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Fc27Example,
});

type ExamplePlayer = {
  name: string;
  positions: string[];
  overall: number;
  potential: number | null;
  age: number | null;
  value: number | null;
  wage: number | null;
  contract: string | null;
  nationality: string;
  foot: string | null;
};

const PLAYERS: ExamplePlayer[] = [
  {
    "name": "K. Mbappé",
    "positions": [
      "ST",
      "LW"
    ],
    "overall": 91,
    "potential": null,
    "age": 27,
    "value": null,
    "wage": null,
    "contract": null,
    "nationality": "France",
    "foot": "Right"
  },
  {
    "name": "T. Courtois",
    "positions": [
      "GK"
    ],
    "overall": 90,
    "potential": null,
    "age": 34,
    "value": null,
    "wage": null,
    "contract": null,
    "nationality": "Belgium",
    "foot": "Left"
  },
  {
    "name": "J. Bellingham",
    "positions": [
      "CAM",
      "CM",
      "LM",
      "ST"
    ],
    "overall": 90,
    "potential": null,
    "age": 23,
    "value": null,
    "wage": null,
    "contract": null,
    "nationality": "England",
    "foot": "Right"
  },
  {
    "name": "Vini Jr.",
    "positions": [
      "LW",
      "ST",
      "LM"
    ],
    "overall": 89,
    "potential": null,
    "age": 26,
    "value": null,
    "wage": null,
    "contract": null,
    "nationality": "Brazil",
    "foot": "Right"
  },
  {
    "name": "F. Valverde",
    "positions": [
      "CM",
      "RB",
      "RM",
      "CDM"
    ],
    "overall": 87,
    "potential": null,
    "age": 28,
    "value": null,
    "wage": null,
    "contract": null,
    "nationality": "Uruguay",
    "foot": "Right"
  },
  {
    "name": "Cucurella",
    "positions": [
      "LB"
    ],
    "overall": 86,
    "potential": null,
    "age": 28,
    "value": null,
    "wage": null,
    "contract": null,
    "nationality": "Spain",
    "foot": "Left"
  },
  {
    "name": "Y. Diomande",
    "positions": [
      "RW",
      "LW",
      "RM",
      "LM"
    ],
    "overall": 84,
    "potential": null,
    "age": 19,
    "value": null,
    "wage": null,
    "contract": null,
    "nationality": "Côte d'Ivoire",
    "foot": "Right"
  },
  {
    "name": "Bernardo Silva",
    "positions": [
      "CM",
      "CDM",
      "RW",
      "RM"
    ],
    "overall": 84,
    "potential": null,
    "age": 32,
    "value": null,
    "wage": null,
    "contract": null,
    "nationality": "Portugal",
    "foot": "Left"
  },
  {
    "name": "T. Alexander-Arnold",
    "positions": [
      "RB",
      "RM"
    ],
    "overall": 84,
    "potential": null,
    "age": 27,
    "value": null,
    "wage": null,
    "contract": null,
    "nationality": "England",
    "foot": "Right"
  },
  {
    "name": "I. Konaté",
    "positions": [
      "CB"
    ],
    "overall": 84,
    "potential": null,
    "age": 27,
    "value": null,
    "wage": null,
    "contract": null,
    "nationality": "France",
    "foot": "Right"
  },
  {
    "name": "Éder Militão",
    "positions": [
      "CB"
    ],
    "overall": 84,
    "potential": null,
    "age": 28,
    "value": null,
    "wage": null,
    "contract": null,
    "nationality": "Brazil",
    "foot": "Right"
  },
  {
    "name": "A. Tchouaméni",
    "positions": [
      "CDM",
      "CM",
      "CB"
    ],
    "overall": 84,
    "potential": null,
    "age": 26,
    "value": null,
    "wage": null,
    "contract": null,
    "nationality": "France",
    "foot": "Right"
  },
  {
    "name": "Rodrygo",
    "positions": [
      "LW",
      "RW",
      "ST",
      "LM"
    ],
    "overall": 84,
    "potential": null,
    "age": 25,
    "value": null,
    "wage": null,
    "contract": null,
    "nationality": "Brazil",
    "foot": "Right"
  },
  {
    "name": "A. Rüdiger",
    "positions": [
      "CB"
    ],
    "overall": 83,
    "potential": null,
    "age": 33,
    "value": null,
    "wage": null,
    "contract": null,
    "nationality": "Germany",
    "foot": "Right"
  },
  {
    "name": "D. Dumfries",
    "positions": [
      "RB",
      "RM"
    ],
    "overall": 83,
    "potential": null,
    "age": 30,
    "value": null,
    "wage": null,
    "contract": null,
    "nationality": "Holland",
    "foot": "Right"
  },
  {
    "name": "A. Güler",
    "positions": [
      "RM",
      "CM",
      "CAM",
      "RW"
    ],
    "overall": 83,
    "potential": null,
    "age": 21,
    "value": null,
    "wage": null,
    "contract": null,
    "nationality": "Turkey",
    "foot": "Left"
  },
  {
    "name": "Brahim",
    "positions": [
      "RM",
      "LM",
      "ST",
      "RW"
    ],
    "overall": 81,
    "potential": null,
    "age": 27,
    "value": null,
    "wage": null,
    "contract": null,
    "nationality": "Morocco",
    "foot": "Right"
  },
  {
    "name": "E. Camavinga",
    "positions": [
      "CM",
      "CDM",
      "LB"
    ],
    "overall": 81,
    "potential": null,
    "age": 23,
    "value": null,
    "wage": null,
    "contract": null,
    "nationality": "France",
    "foot": "Left"
  },
  {
    "name": "Álvaro Carreras",
    "positions": [
      "LB",
      "CB",
      "LM"
    ],
    "overall": 81,
    "potential": null,
    "age": 23,
    "value": null,
    "wage": null,
    "contract": null,
    "nationality": "Spain",
    "foot": "Left"
  },
  {
    "name": "D. Huijsen",
    "positions": [
      "CB"
    ],
    "overall": 81,
    "potential": null,
    "age": 21,
    "value": null,
    "wage": null,
    "contract": null,
    "nationality": "Spain",
    "foot": "Right"
  },
  {
    "name": "F. Mendy",
    "positions": [
      "LB"
    ],
    "overall": 80,
    "potential": null,
    "age": 31,
    "value": null,
    "wage": null,
    "contract": null,
    "nationality": "France",
    "foot": "Left"
  },
  {
    "name": "A. Lunin",
    "positions": [
      "GK"
    ],
    "overall": 80,
    "potential": null,
    "age": 27,
    "value": null,
    "wage": null,
    "contract": null,
    "nationality": "Ukraine",
    "foot": "Right"
  },
  {
    "name": "Endrick",
    "positions": [
      "ST",
      "RW",
      "CAM",
      "RM"
    ],
    "overall": 79,
    "potential": null,
    "age": 20,
    "value": null,
    "wage": null,
    "contract": null,
    "nationality": "Brazil",
    "foot": "Left"
  },
  {
    "name": "Asencio",
    "positions": [
      "CB",
      "RB"
    ],
    "overall": 78,
    "potential": null,
    "age": 23,
    "value": null,
    "wage": null,
    "contract": null,
    "nationality": "Spain",
    "foot": "Right"
  },
  {
    "name": "Carlos Espí",
    "positions": [
      "ST"
    ],
    "overall": 77,
    "potential": null,
    "age": 21,
    "value": null,
    "wage": null,
    "contract": null,
    "nationality": "Spain",
    "foot": "Right"
  },
  {
    "name": "Thiago Pitarch",
    "positions": [
      "CM",
      "CDM",
      "CAM"
    ],
    "overall": 70,
    "potential": null,
    "age": 19,
    "value": null,
    "wage": null,
    "contract": null,
    "nationality": "Spain",
    "foot": "Right"
  },
  {
    "name": "Manuel Ángel",
    "positions": [
      "CM",
      "CDM",
      "CAM"
    ],
    "overall": 65,
    "potential": null,
    "age": 22,
    "value": null,
    "wage": null,
    "contract": null,
    "nationality": "Spain",
    "foot": "Right"
  },
  {
    "name": "Alexis Ciria",
    "positions": [
      "LW",
      "LM"
    ],
    "overall": 65,
    "potential": null,
    "age": 18,
    "value": null,
    "wage": null,
    "contract": null,
    "nationality": "Spain",
    "foot": "Right"
  },
  {
    "name": "Daniel Yáñez",
    "positions": [
      "RW",
      "RM"
    ],
    "overall": 64,
    "potential": null,
    "age": 19,
    "value": null,
    "wage": null,
    "contract": null,
    "nationality": "Spain",
    "foot": "Left"
  },
  {
    "name": "Cestero",
    "positions": [
      "CM",
      "CDM"
    ],
    "overall": 64,
    "potential": null,
    "age": 20,
    "value": null,
    "wage": null,
    "contract": null,
    "nationality": "Spain",
    "foot": "Right"
  },
  {
    "name": "Fortea",
    "positions": [
      "RB",
      "RM"
    ],
    "overall": 63,
    "potential": null,
    "age": 19,
    "value": null,
    "wage": null,
    "contract": null,
    "nationality": "Spain",
    "foot": "Right"
  },
  {
    "name": "Sergio Mestre",
    "positions": [
      "GK"
    ],
    "overall": 60,
    "potential": null,
    "age": 21,
    "value": null,
    "wage": null,
    "contract": null,
    "nationality": "Spain",
    "foot": "Right"
  }
];

const DASH = "\u2013";

function money(value: number | null): string {
  if (value == null) return DASH;
  if (value >= 1_000_000_000) return `\u20ac${(value / 1_000_000_000).toFixed(2)}bn`;
  if (value >= 1_000_000) return `\u20ac${Math.round(value / 1_000_000)}m`;
  return `\u20ac${Math.round(value / 1_000)}k`;
}

function Fc27Example() {
  const identity = clubIdentity("Real Madrid");
  const avgOvr = PLAYERS.reduce((sum, p) => sum + p.overall, 0) / PLAYERS.length;
  const avgAge = PLAYERS.reduce((sum, p) => sum + (p.age ?? 0), 0) / PLAYERS.length;

  return (
    <div className="ov-page min-h-screen bg-ov-bg text-ov-text">
      <div className="mx-auto max-w-[560px] px-6 pb-24">
        <p className="mt-6 rounded-xl border border-ov-line bg-ov-card px-4 py-3 text-[13px] leading-relaxed text-ov-muted">
          Example only. This career is not loaded into the app.
        </p>

        <header className="flex h-16 items-center gap-3 border-b border-ov-line">
          <span
            aria-hidden
            className="flex size-8 shrink-0 items-center justify-center rounded-full border border-ov-line bg-ov-card text-[11px] font-medium tracking-tight text-ov-muted"
          >
            {identity.code}
          </span>
          <h1 className="min-w-0 flex-1 truncate text-[20px] font-medium">{identity.fullName}</h1>
          <button
            type="button"
            className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-xl border border-ov-line px-3 text-[15px] text-ov-text"
          >
            26/27
            <ChevronDown className="size-4 text-ov-muted" aria-hidden />
          </button>
        </header>

        <section aria-labelledby="example-rating" className="py-8">
          <h2 id="example-rating" className="text-[13px] text-ov-muted">Avg. OVR</h2>
          <p className="mt-2 text-[56px] font-light leading-none tracking-[-0.04em] tabular-nums">{avgOvr.toFixed(1)}</p>
          <p className="mt-4 text-[13px] text-ov-muted">
            {PLAYERS.length} players · {money(null)} · {avgAge.toFixed(1)} yrs
          </p>
        </section>

        <section aria-labelledby="example-squad">
          <h2 id="example-squad" className="mb-2 text-[13px] text-ov-muted">Squad</h2>
          <ul>
            {PLAYERS.map((player) => (
              <li key={player.name} className="border-b border-ov-line py-4">
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{player.name}</p>
                    <p className="mt-1 text-[13px] text-ov-muted">
                      {player.positions.join(" · ")} · POT {player.potential ?? DASH}
                    </p>
                    <p className="mt-1 text-[13px] text-ov-muted">
                      {player.age ?? DASH} yrs · {money(player.value)} · {money(player.wage)}/wk · {player.contract ?? DASH}
                    </p>
                  </div>
                  <span className="flex shrink-0 items-baseline gap-2">
                    <span className="text-xl font-normal tabular-nums">{player.overall}</span>
                    <span className="text-[13px] text-ov-muted">OVR</span>
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <p className="mt-8 text-[13px] leading-relaxed text-ov-muted">
          Starting squad from FC 27, data from September 2026. Your save may differ slightly. Players out on loan may be
          missing, and loaned-in players are not marked.
        </p>
      </div>
    </div>
  );
}
