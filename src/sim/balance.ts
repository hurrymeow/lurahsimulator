// Tunable numbers that are not tied to one building.
import { YEAR_SCALE } from './calendar';
export const START = { rupiah: 5_000_000, sabar: 60, orangDalam: 1, viral: 0 };
export const START_RESIDENTS = 4;
export const IURAN = 25_000;
/** Shops earn up to this much more as Sejahtera climbs from 50 to 100. Nothing below 50, so a young kampung is never taxed. */
export const SEJAHTERA_SHOP = 0.25;
export const INFLATION_PER_YEAR = Math.round(((1.03 ** YEAR_SCALE) - 1) * 10000) / 10000;
/** Reasons in the yearly price banner (`price.reason.N`), from decisions/staff-requests.md section 4. */
export const PRICE_REASONS = 12;
export const LEVEL_BONUS = 0.6;
export const REFUND = 0.5;
export const BASE_ATTRACT = 4;
export const ARRIVE_MIN_SABAR = 25;
export const LEAVE_BELOW_SABAR = 15;
export const MIN_RESIDENTS = 2;
export const QUEUE_SABAR_DRAIN = 1;
export const BROKE_SABAR_DRAIN = 1;
export const VIRAL_DECAY = 0.1;
/** Favours are forgotten: Orang Inside fades 5% a week, so it settles near 20x its weekly income instead of piling up (decisions/orang-inside-fades.md). */
export const ORANG_DALAM_FADE = 0.05;
export const SABAR_MAX = 100;
export const VIRAL_MAX = 100;
/** Each building past the first SPRAWL_FREE makes the next one dearer: land, permits and "uang rapat" grow with the kampung. */
export const SPRAWL_FREE = 10;
export const SPRAWL_STEP = 0.03;
/** Share of building income that goes up the chain as "setoran". Paying is the choice, so the kas never snowballs. */
export const SETORAN_RATE = 0.1;
/** Popularitas lost each month per resident: bigger kampung, bigger expectations. */
export const EXPECT_PER_RESIDENT = 0.14;
/** In the Kecamatan a resident expects this share as much: 250 residents are a goal there, and 35 Popularitas must stay in reach. */
export const EXPECT_KEC = { share: 0.6 };
/** At the Kelurahan the player's kampung spans two RTs of land, so each resident weighs less. */
export const EXPECT_KEL = { share: 0.7 };
/**
 * At the Kelurahan, residents past `from` expect only `share` as much. Without it a kampung that grew past the
 * 3-star 200 settled under the Popularitas bar for good (TODO: "Stop a big kampung getting stuck"). decisions/big-kampung-taper.md.
 */
export const EXPECT_TAPER = { from: 200, share: 0.5 };
/** Months without anything new before the pacing director steps in. */
export const NOVELTY_GAP = 8;
/** Each Viral point adds this fraction to shop income. */
export const VIRAL_INCOME = 0.005;
/** Below this, the kampung slowly calms down on its own, so Sabar never gets stuck at zero. */
export const SABAR_REGEN_BELOW = 30;
export const SABAR_REGEN = 4;
/** A report card lands every this many months (yearly). */
export const QUARTER_MONTHS = 12;
/** Grade rewards. A bad grade costs nothing, it only misses the bonus. */
export const GRADE_BONUS = {
  S: { sabar: 5, orangDalam: 1 },
  A: { sabar: 3 },
  B: { sabar: 1 },
  C: {},
  D: {},
} as const;


/** AI-run RTs. */
export const NEIGHBOUR = {
  /** Sabar every Posyandu level adds to an AI RT's modelled Sabar. */
  sabarPerPosyandu: 3,
  /** Rp one Dana pays an RT, before inflation. Each Dana is one build. Matches RW.danaPerBuild. */
  fundCost: 1_000_000,
  /** Builds one RT can have banked at once. */
  fundMax: 12,
  /** The bigger Dana button: this many builds at once. */
  fundBulk: 6,
  /**
   * Banked Dana speeds an RT up: each build past the first adds pace, with diminishing returns.
   * Boost = boostMax x (1 - boostDecay^(banked - 1)): 1 banked 0%, 3 about 36%, 6 about 67%, 12 about 91%.
   */
  boostMax: 1,
  boostDecay: 0.8,
  /** Auto-dana tops an RT back up to the level the player picks, and never spends the kas below this floor. */
  autoLevels: [3, 6, 12],
  autoFloor: 5_000_000,
  /** Orang Dalam a takeover costs: a word with Pak RW. Handing an RT back is free. */
  takeoverOd: 3,
  /** Months between builds at no boost. Rajin builds faster. */
  buildEvery: 3,
  buildEveryRajin: 2,
  /** Rajin earns this much more from each building. Kept for the iuran their residents pay. */
  rajinIuran: 1.2,
  /** Sabar an AI RT holds, from a base plus its social buildings. */
  sabarBase: 45,
  sabarPerSocial: 5,
  sabarMax: 80,
  startPop: 2,
  /** Kunjungan (a visit): Orang Dalam it costs, warga it brings at once, and weeks before the same RT can be visited again. */
  visitOd: 1,
  visitWarga: 3,
  visitEvery: 12,
};

/** The tukang parkir liar. */
export const PARKIR = {
  /** Chance a new ordinary shop draws one, after the first, which always does. */
  chance: 0.3,
  /** Never more than this many on the player's map at once. */
  cap: 4,
  /** Clearing one without a Hansip on duty costs this much Orang Dalam. */
  orangDalam: 1,
  /** Chance a cleared one comes back to the same shop, and when. */
  comeback: 0.3,
  backMin: 3,
  backMax: 6,
};

/** Stempel, the RW's permit stamps. */
export const STEMPEL = {
  /** Stamps a month with no Balai RW, and what each Balai RW adds. */
  base: 1,
  perBalai: 1,
  /** Stamps in hand never pile up past this. */
  stockMax: 6,
  /** Backlog limit the RW's first star counts against. */
  clearUnder: 5,
  /** Sabar lost a month for each letter still waiting. */
  sabarPerLetter: 0.5,
  /** Letters a build in Kampung Sebelah sends at the RW. */
  perBuild: 1,
};

/** Most extra income decorations can add to one building, however many stand nearby. */
export const DECOR_CAP = 0.6;

/** Most tukang that speed up construction. Each one adds a quarter more progress a month. */
export const TUKANG_MAX = 3;

/**
 * The least a paid event option costs at each stage: `months` of net income for a Rupiah price, and `od` times the listed
 * Orang Inside. Event prices were set for the RT, so from the Kelurahan on the paid side cost 0.02 to 0.3 months of income
 * or 1 Orang Inside out of 50 to 75, and was always the obvious pick (decisions/late-event-costs.md).
 */
export const EVENT_STAGE_COST: Record<'rt' | 'rw' | 'kelurahan' | 'kecamatan', { months: number; od: number }> = {
  rt: { months: 0, od: 1 },
  rw: { months: 0, od: 1 },
  kelurahan: { months: 0.3, od: 3 },
  kecamatan: { months: 0.4, od: 4 },
};

/**
 * From the Kelurahan on, a paid option also costs this many weeks of income per point of Popularitas it gains over the
 * free first option. Before, 0.3 weeks bought a swing of 5 to 10 points (Sembako −2 or +8), so paying won every time
 * at any Popularitas; now it pays when Popularitas is low and not when it is high (decisions/late-event-swing.md).
 */
export const EVENT_SWING_PRICE: Record<'rt' | 'rw' | 'kelurahan' | 'kecamatan', number> = { rt: 0, rw: 0, kelurahan: 0.1, kecamatan: 0.1 };
