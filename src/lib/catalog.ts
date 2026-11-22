export type DocDef = {
  id: string;
  title: string;
  say: string;
  canNa: boolean;
  captureHin?: boolean;
  noteLabel?: string;
};

export type CheckDef = {
  id: string;
  title: string;
  say: string;
};

export const DOCS: DocDef[] = [
  {
    id: "hull-title",
    title: "Hull title",
    say: "This paper says who owns the boat.",
    canNa: false,
  },
  {
    id: "hin",
    title: "Hull ID number",
    say: "Letters and numbers on the back of the boat. It should match the title.",
    canNa: false,
    captureHin: true,
  },
  {
    id: "registration",
    title: "Registration",
    say: "The current state card or sticker.",
    canNa: false,
  },
  {
    id: "uscg",
    title: "Coast Guard document",
    say: "Some bigger boats have this instead of a state title.",
    canNa: true,
  },
  {
    id: "engine-title",
    title: "Engine title",
    say: "Some states title the motor on its own. Ask if this motor has one.",
    canNa: true,
  },
  {
    id: "trailer-title",
    title: "Trailer title",
    say: "Only if the boat has a trailer. The trailer has its own title.",
    canNa: true,
  },
  {
    id: "warranty",
    title: "Warranty",
    say: "Papers that show what is still covered.",
    canNa: true,
    noteLabel: "What is still covered?",
  },
  {
    id: "service",
    title: "Service records",
    say: "Oil changes, repairs, and hours. Buyers ask for these.",
    canNa: true,
    noteLabel: "What records do they have?",
  },
  {
    id: "manuals",
    title: "Manuals",
    say: "The books that came with the boat and the motor.",
    canNa: true,
  },
  {
    id: "survey",
    title: "Old survey",
    say: "A written inspection from a surveyor, if the seller has one.",
    canNa: true,
  },
  {
    id: "insurance",
    title: "Insurance",
    say: "The seller's policy, if they will share it.",
    canNa: true,
  },
  {
    id: "lien",
    title: "Loan payoff",
    say: "If a bank had a loan on the boat, you need proof it is paid off.",
    canNa: true,
  },
];

export const OUTSIDE: CheckDef[] = [
  { id: "hull", title: "Hull", say: "Look at the bottom and the sides. Any cracks, blisters, or repairs?" },
  { id: "transom", title: "Transom", say: "The flat back of the boat. Look for cracks or flex." },
  { id: "deck", title: "Deck", say: "Walk the floor. Any soft spots or cracks?" },
  { id: "stringers", title: "Stringers", say: "The bones inside the hull, if you can see them." },
  { id: "rub-rail", title: "Rub rail", say: "The trim around the edge. Loose, cracked, or fine?" },
  { id: "windshield", title: "Windshield", say: "Is it clear, and is it held on tight?" },
  { id: "seats", title: "Seats and vinyl", say: "Tears, foam showing, or sun damage?" },
  { id: "canvas", title: "Canvas and covers", say: "Are the covers there, and can you use them?" },
  { id: "hardware", title: "Cleats and rails", say: "Metal hardware. Loose, bent, or solid?" },
];

export const SAFETY: CheckDef[] = [
  { id: "extinguishers", title: "Fire extinguishers", say: "Are they on the boat, and is the gauge in the green?" },
  { id: "jackets", title: "Life jackets", say: "Is there a life jacket for every person who will be aboard?" },
  { id: "throwable", title: "Throwable", say: "A life ring or a throwable cushion, where you can grab it." },
  { id: "flares", title: "Flares", say: "On the boat, and not expired." },
  { id: "horn", title: "Horn or whistle", say: "A way to make a sound signal." },
  { id: "lights", title: "Navigation lights", say: "Do the running lights turn on?" },
  { id: "radio", title: "VHF radio", say: "Does the radio turn on?" },
  { id: "first-aid", title: "First aid kit", say: "Is there a kit on the boat?" },
  { id: "bilge", title: "Bilge pump", say: "Turn it on. Does it run?" },
  { id: "kill-switch", title: "Kill switch", say: "Is the clip there, and does it fit the switch?" },
  { id: "fuel-leak", title: "Fuel smell", say: "Do you smell gas, or see a fuel leak? Not OK means yes, you do." },
];

export const DOCK: CheckDef[] = [
  { id: "plug", title: "Drain plug", say: "Is the plug in before you leave the dock?" },
  { id: "oil", title: "Oil", say: "Check the oil. Is the level where it should be?" },
  { id: "coolant", title: "Coolant", say: "If this motor has coolant, is the level good? Skip for a simple outboard." },
  { id: "fuel", title: "Fuel", say: "Is there enough fuel for the sea trial?" },
  { id: "batteries", title: "Batteries", say: "Are the battery switches on?" },
  { id: "seacocks", title: "Seacocks", say: "Water can reach the motor. Heads and intakes are set the safe way." },
  { id: "steering", title: "Steering", say: "Turn the wheel. Does it move freely, dock lines clear?" },
  { id: "neutral", title: "Neutral", say: "Is the shifter in neutral before you start?" },
  { id: "blower", title: "Blower", say: "Inboards need the blower first. Skip this on an outboard." },
  { id: "lines", title: "Lines and fenders", say: "Ready to cast off, and ready to come back." },
  { id: "weather", title: "Weather", say: "Is it a fair day to take this boat out?" },
  { id: "radio-on", title: "Radio on", say: "Turn the VHF on before you leave." },
  { id: "people-clear", title: "People clear", say: "Nobody is in the water near the motor." },
];

export const TRIAL: CheckDef[] = [
  { id: "start", title: "It started", say: "Turn the key. Did the motor start?" },
  { id: "shift", title: "It shifted", say: "Did it go into forward and back?" },
  { id: "smooth", title: "It ran smooth", say: "Underway, did it feel smooth? No bad shake or heat?" },
  { id: "alarms", title: "No alarms", say: "Did any warning light or alarm come on? Not OK means yes, one did." },
  { id: "steer", title: "Steering underway", say: "Did the boat turn the way you expected?" },
  { id: "tabs", title: "Trim tabs", say: "If the boat has tabs, did they work? Skip if it has none." },
  { id: "electronics", title: "Screens on the water", say: "Did the plotter, sounder, and radio work underway?" },
  { id: "after", title: "Bilge after the run", say: "When you came back, was water where it should not be?" },
];

export function titleFor(list: { id: string; title: string }[], id: string) {
  return list.find((item) => item.id === id)?.title ?? id;
}
