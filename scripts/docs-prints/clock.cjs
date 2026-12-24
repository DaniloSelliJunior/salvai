// Loaded before the app (NODE_OPTIONS=--require): the clock starts at
// SALVAI_PRINTS_NOW and runs from there, so the prints always show the same
// day of the same term.
const RealDate = Date;
const offset = RealDate.parse(process.env.SALVAI_PRINTS_NOW) - RealDate.now();
const now = () => RealDate.now() + offset;

globalThis.Date = new Proxy(RealDate, {
  construct: (target, args, newTarget) => Reflect.construct(target, args.length === 0 ? [now()] : args, newTarget),
  apply: () => new RealDate(now()).toString(),
  get: (target, key, receiver) => (key === "now" ? now : Reflect.get(target, key, receiver)),
});
