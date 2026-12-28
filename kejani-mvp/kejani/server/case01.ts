// Server only. Never import this from client code.
import type { Colour, Footwear, Scent, Clue } from '../shared/types';

export const CHARACTERS = [
  { id: 'rafi', name: 'Rafi', bio: 'Bride’s cousin, self-appointed event manager' },
  { id: 'shathi', name: 'Shathi Apa', bio: 'Runs the parlour on the ground floor' },
  { id: 'babul', name: 'Babul Mama', bio: 'The uncle who has an opinion on everything' },
  { id: 'mitu', name: 'Mitu', bio: 'Filming every second for her page' },
  { id: 'tareq', name: 'Tareq', bio: 'Home tutor, arrived suspiciously early' },
  { id: 'rokeya', name: 'Rokeya Khala', bio: 'Neighbour who knows every family’s history' },
  { id: 'jamal', name: 'Jamal Bhai', bio: 'Decorator still waiting for his payment' },
  { id: 'nusrat', name: 'Nusrat', bio: 'Bride’s school friend, back from Chattogram' },
  { id: 'kamal', name: 'Kamal Chacha', bio: 'Retired bank clerk and ludo champion' },
  { id: 'sohel', name: 'Sohel', bio: 'Photographer with a dying battery' },
];
export const COLOURS: Colour[] = ['maroon', 'mustard', 'teal'];
export const FOOTWEAR: Footwear[] = ['sandals', 'sneakers', 'nagra shoes'];
export const SCENTS: Scent[] = ['rose attar', 'sandalwood attar', 'lemon hair oil'];

export const INCIDENT = {
  title: 'Case 01: The Missing Gold Chain',
  place: 'Shantibag Lane, the Chowdhury family’s holud-and-wedding house',
  time: 'Last night, between 9:40 and 9:55 PM, while the biryani was being served',
  text: 'The bride’s gold chain vanished from the steel almirah. Everyone claims they were busy eating biryani. Someone is lying.',
  objective: 'Find the three traces the thief left, work out who matches all three, and vote.',
};
export const ALIBIS = [
  'I was at the second biryani table, fighting for the last egg.',
  'I was helping serve borhani near the gate.',
  'I was on a phone call on the stairs.',
  'I was in the queue for a second plate.',
  'I was fixing the fairy lights by the wall.',
  'I was washing my hands at the tubewell.',
];
export const RUMOURS = [
  'Someone says the cook hid six chicken legs for himself.',
  'Apparently the groom’s side counted the plates twice.',
  'They say the chain was made in Old Dhaka. Or maybe not.',
  'Word is somebody’s nephew failed maths again.',
  'A goat was seen near the stage. Nobody can explain it.',
  'The DJ played the same song eleven times.',
  'Someone borrowed a pressure cooker in 2019 and never returned it.',
  'The paan shop claims it saw everything. It sees nothing after 9.',
  'One auntie has already arranged three more marriages tonight.',
  'The generator man says he is only here for the food.',
];
export const HERRINGS: Record<string, Clue> = {
  rooftop: { id: 'h-roof', source: 'Rooftop', title: 'A hidden envelope', text: 'An envelope with “LOAN, DO NOT TELL AMMA” sits behind the water tank. It is dated three months ago and never mentions the chain.' },
  alley: { id: 'h-alley', source: 'Local Alley', title: 'The running shadow', text: 'A rickshaw puller saw someone run off with a shiny packet at 9:20 PM, before the chain was last seen safe at 9:40.' },
};
