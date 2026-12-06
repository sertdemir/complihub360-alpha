import figma from "@figma/code-connect";
import { SessionListRow } from "./SessionListRow";
import { UnitGrid } from "../ui/Stats";

// Code Connect: Compass "Session Row" (Set 2188:13682, Cards-Seite) -> SessionListRow.
// State=Hover ist im Code die Hover-Fläche des Buttons, kein Prop.
// Show Market 2/3 steuern in Figma die Zahl der Markt-Chips; im Code ergibt
// sie sich aus `markets` (Beispiel: drei Märkte). „Action“ trägt in Figma den Pfeil mit („Öffnen →“),
// im Code hängt die Komponente ihn selbst an: actionLabel ohne Pfeil übergeben.
figma.connect(
  SessionListRow,
  "https://www.figma.com/design/a4BeKbsBGoHkcudhKXUJTl?node-id=2188-13682",
  {
    props: {
      title: figma.string("Title"),
      subtitle: figma.string("Subtitle"),
      doneCount: figma.string("Done Count"),
      doneLabel: figma.string("Done Label"),
      edited: figma.string("Edited"),
      action: figma.string("Action"),
    },
    example: ({ title, subtitle, doneCount, doneLabel, edited, action }) => (
      <SessionListRow
        title={title}
        subtitle={subtitle}
        markets={["DE", "FR", "AT"]}
        progress={<UnitGrid parts={[{ n: 13, cls: "bg-unit-rest", label: "offen" }, { n: 1, cls: "bg-unit-done", label: "erledigt" }]} on fluid size={9} gap={3} />}
        done={<>{doneCount} {doneLabel}</>}
        edited={edited}
        actionLabel={action}
        onOpen={() => {}}
      />
    ),
  }
);
