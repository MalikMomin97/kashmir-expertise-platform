import { ServiceArt } from "./service-art";
/** The orange and outlined shapes behind the sign-in panel. Decoration only. */
export const Shapes = () => <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden max-lg:hidden">
  <div className="leaf bottom-[6%] right-[calc(50%+10rem)] h-[52%] w-[21rem]"><span className="absolute bottom-6 left-6 size-12 rounded-full bg-navy" /><span className="float absolute inset-x-0 top-[18%] block pr-8"><ServiceArt name="Visiting cards" category="Cards" /></span></div>
  <div className="absolute left-[calc(50%+10rem)] top-[7%] h-[46%] w-[20rem] rounded-r-full border-2 border-sun"><span className="absolute -bottom-6 right-16 size-12 rounded-full bg-navy" /><span className="absolute inset-x-0 top-[16%] block pl-16 pr-4"><ServiceArt name="Bill books" category="Printing" /></span></div></div>;
