import { NenSprite } from "./nen-sprite";

/**
 * Nen, the little pixel guardian.
 *
 * All motion is CSS (see `.nen-guardian` in globals.css): it greets with a few
 * bobs and blinks, moves again on hover, and is otherwise fully at rest. It must
 * never drive React state per frame, because it is mounted on every page.
 */

const PALETTE: Record<string, string> = {
  o: "#0566C6", // C.blueDeep
  b: "#037EF6", // C.blue
  l: "#46B6FF", // C.blueLite
  w: "#FFFFFF", // C.white
  p: "#0B1220", // C.ink
  c: "#03D9FD", // C.cyan
  a: "#BfE4FF",
};

const OPEN = [
  "....oooooo....",
  "..oobbbbbboo..",
  ".obblllllllbo.",
  "obblllllllllbo",
  "obllwwllwwllbo",
  "obllpwllpwllbo",
  "obllwwllwwllbo",
  "obllllllllllbo",
  "obllllccllllbo",
  "obllllccllllbo",
  ".obllllllllbo.",
  "..oobbllbboo..",
  "....oooooo....",
] as const;

const BLINK = [
  "....oooooo....",
  "..oobbbbbboo..",
  ".obblllllllbo.",
  "obblllllllllbo",
  "obllllllllllbo",
  "oblloolloollbo",
  "obllllllllllbo",
  "obllllllllllbo",
  "obllllccllllbo",
  "obllllccllllbo",
  ".obllllllllbo.",
  "..oobbllbboo..",
  "....oooooo....",
] as const;

const WIDE = [
  "....oooooo....",
  "..oobbbbbboo..",
  ".obblllllllbo.",
  "oblwwwllwwwlbo",
  "oblppwllppwlbo",
  "oblppwllppwlbo",
  "oblwwwllwwwlbo",
  "obllllllllllbo",
  "obllllllllllbo",
  "obllllccllllbo",
  ".obllllllllbo.",
  "..oobbllbboo..",
  "....oooooo....",
] as const;

export function WebNenGuardian({
  pixel = 5,
  alert = false,
}: {
  pixel?: number;
  /** Wide-eyed, used while the panel is open. */
  alert?: boolean;
}) {
  return (
    <span className="nen-guardian relative block" data-alert={alert || undefined}>
      <span
        aria-hidden="true"
        className="absolute -inset-3 rounded-full bg-[radial-gradient(circle,#03D9FD33_0%,#037EF61a_45%,transparent_70%)]"
      />
      <NenSprite grid={alert ? WIDE : OPEN} palette={PALETTE} pixel={pixel} className="relative" />
      {!alert && (
        <NenSprite
          grid={BLINK}
          palette={PALETTE}
          pixel={pixel}
          className="nen-guardian-blink absolute inset-0"
        />
      )}
    </span>
  );
}
