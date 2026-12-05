import figma from "@figma/code-connect";
import { RequestCard } from "./RequestCard";
import { Button } from "./Button";

// Code Connect: Compass "Request Card" (1444:605) -> RequestCard.
// Die Achse Layout (Desktop | Mobile) hat keine Prop: die Komponente schaltet
// bei 600 px selbst um. "Show Menu" und der Menue-Knopf gehoeren im Code zum
// action-Slot des Aufrufers (siehe pages/user/AnfragenTab.tsx).
figma.connect(
  RequestCard,
  "https://www.figma.com/design/a4BeKbsBGoHkcudhKXUJTl?node-id=1444-605",
  {
    props: {
      context: figma.string("Context"),
      statusLabel: figma.string("Status Label"),
      company: figma.string("Company"),
      meta: figma.boolean("Show Meta", { true: figma.string("Meta"), false: undefined }),
      slaLabel: figma.string("SLA Label"),
      slaValue: figma.boolean("Show SLA", { true: figma.string("SLA Value"), false: undefined }),
      status: figma.enum("Status", {
        "Awaiting Confirm": "awaiting-confirm",
        "Awaiting Reply": "awaiting-reply",
        Active: "active",
      }),
    },
    example: ({ context, status, statusLabel, company, meta, slaLabel, slaValue }) => (
      <RequestCard
        context={context} status={status} statusLabel={statusLabel}
        company={company} meta={meta} slaLabel={slaLabel} slaValue={slaValue}
        action={<Button variant="primary" size="sm">Open · confirm</Button>}
      />
    ),
  }
);
