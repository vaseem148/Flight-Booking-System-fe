import { city } from './world';
import type { Age, Flight, FlightWithView, Meal, Phase, Status, View } from './types';
import { list, time } from './say';

export const AGES: Record<Age, [string, string]> = {
  adult: ['adult', 'adults'],
  child: ['child', 'children'],
  infant: ['baby', 'babies'],
};

export const MEALS: Record<Meal, string> = {
  usual: 'What everybody gets',
  vegetarian: 'Vegetarian meal',
  vegan: 'Vegan meal',
  jain: 'Jain meal',
  seafood: 'Seafood',
  gluten: 'Gluten-free meal',
  diabetic: 'Diabetic meal',
  child: 'Children’s meal',
};

export const PHASES: Record<Phase, { en: string; ar: string }> = {
  scheduled: { en: 'On time', ar: 'في الموعد' },
  checkin: { en: 'Check-in open', ar: 'تسجيل الدخول' },
  gate: { en: 'Go to gate', ar: 'إلى البوابة' },
  boarding: { en: 'Boarding', ar: 'الصعود' },
  last: { en: 'Last call', ar: 'النداء الأخير' },
  closed: { en: 'Gate closed', ar: 'أُغلقت البوابة' },
  taxiing: { en: 'Departed', ar: 'غادرت' },
  air: { en: 'In the air', ar: 'في الجو' },
  landed: { en: 'Landed', ar: 'هبطت' },
  arrived: { en: 'Arrived', ar: 'وصلت' },
  cancelled: { en: 'Cancelled', ar: 'أُلغيت' },
};
export const phase = (s: Status) =>
  s.delay > 10 && ['scheduled', 'checkin'].includes(s.state) ? { en: 'Delayed', ar: 'متأخرة' } : PHASES[s.state];

const WHY = {
  sunrise: 'for the sunrise',
  sunset: 'for the sunset',
  sights: 'for what lies below',
  moon: 'for the moon',
  shade: 'to keep the sun out of your eyes',
};
export const advice = (v: View) =>
  v.advice && v.advice.side !== 'middle' ? `Sit on the ${v.advice.side} ${WHY[v.advice.why]}` : '';

/** Whose clock it is, where the two ends of a flight do not agree. */
export const clockOf = (f: Flight) => (f.off_zone === f.on_zone ? '' : ` ${city(f.from)} time`);

/** What happens in the sky of a flight, in one line. */
export function sky(f: FlightWithView): string {
  const parts = f.moments.map((m, i) => {
    const where = m.side === 'middle' ? '' : ` on the ${m.side}`;
    return `${m.what}${where} at ${time(m.at, f.flight.off_zone)}${i === f.moments.length - 1 ? clockOf(f.flight) : ''}`;
  });
  const moon = f.moon && parts.length < 2 && f.moon.lit > 60 ? `${f.moon.lit > 95 ? 'a full' : 'a bright'} moon` : '';
  const best = f.sights[0];
  if (moon && best && best.side === f.moon!.side) parts.push(`${moon} and ${best.name} on the ${best.side}`);
  else {
    if (moon) parts.push(`${moon} on the ${f.moon!.side}`);
    if (best && parts.length < 3) parts.push(`${best.name} on the ${best.side}`);
  }
  if (!parts.length) {
    const [first, last] = [f.strip.sun[0]!, f.strip.sun.at(-1)!];
    if (Math.max(...f.strip.sun) > -8) return 'Daylight all the way';
    if (Math.max(...f.strip.sun) < -90) return 'Stars all the way';
    return last > first ? 'Night, and the first light before landing' : 'The last light, and then the night';
  }
  const text = list(parts);
  return text[0]!.toUpperCase() + text.slice(1);
}

/** The side with the better picture. */
export const better = (v: View): 'left' | 'right' => {
  if (v.advice?.side === 'left' || v.advice?.side === 'right') return v.advice.side;
  const middle = v.strip.side.filter((s) => s > 0).length;
  return middle > v.strip.side.length / 2 ? 'right' : 'left';
};
/** Which part of the sky to begin with: where the aircraft is, and before it leaves, where the sun touches the horizon. */
export function moment(s: Status, v: View, now: number): number {
  const part = (t: number) => Math.max(0, Math.min(1, (t - s.off) / (s.on - s.off)));
  return part(now < s.off && v.moments[0] ? v.moments[0].at : now);
}
export const route = (from: string, to: string) => `${city(from)} to ${city(to)}`;
