/** The small low characters there are: v₀, vₘₐₓ, Wₒᵤₜ. One table, so whatever UJI writes it can read back. */
export const TO_SMALL: Record<string, string> = { '0': '₀', '1': '₁', '2': '₂', '3': '₃', '4': '₄', '5': '₅', '6': '₆', '7': '₇', '8': '₈', '9': '₉', a: 'ₐ', e: 'ₑ', h: 'ₕ', i: 'ᵢ', k: 'ₖ', l: 'ₗ', m: 'ₘ', n: 'ₙ', o: 'ₒ', p: 'ₚ', r: 'ᵣ', s: 'ₛ', t: 'ₜ', u: 'ᵤ', x: 'ₓ' };
export const FROM_SMALL: Record<string, string> = Object.fromEntries(Object.entries(TO_SMALL).map(([big, small]) => [small, big]));
/** For the inside of a [ ] in a pattern. */
export const SMALL = Object.values(TO_SMALL).join('');
