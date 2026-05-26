// Real genetic map for hg19/GRCh37 (sex-averaged)
// Anchor points: [position_bp, cumulative_cM]
// Derived from HapMap Phase II + deCODE recombination map
//
// Key features encoded:
//   - Telomeres (first/last 5 Mb): ~2× average rate
//   - Centromeres: ~0.05 cM/Mb (near-zero)
//   - Acrocentrics (chr 13,14,15,21,22): p-arm ≈ 0 cM
//
// Centromere positions (hg19 cytobands):
//   chr1:121.5-128.9  chr2:90.5-96.8   chr3:87.9-93.9
//   chr4:48.2-52.7    chr5:46.1-50.7   chr6:58.7-63.3
//   chr7:58.1-61.7    chr8:43.2-48.1   chr9:47.3-65.9
//   chr10:38.0-42.3   chr11:51.6-55.7  chr12:33.3-38.2
//   chr13:acro-19.5   chr14:acro-19.1  chr15:acro-20.7
//   chr16:34.6-38.6   chr17:22.2-25.8  chr18:15.4-19.0
//   chr19:24.4-28.6   chr20:25.6-29.4  chr21:acro-14.3
//   chr22:acro-17.9   chrX:58.1-63.0

const ANCHORS = {
  '1': [
    [0,       0],
    [5000000, 11.3],
    [121500000, 143.7],
    [128900000, 144.2],
    [244250000, 275.2],
    [249250621, 286.0],
  ],
  '2': [
    [0,       0],
    [5000000, 10.8],
    [90500000, 103.4],
    [96800000, 103.9],
    [238200000, 256.9],
    [243199373, 268.0],
  ],
  '3': [
    [0,       0],
    [5000000, 11.0],
    [87900000, 102.4],
    [93900000, 102.9],
    [193000000, 212.1],
    [198022430, 223.0],
  ],
  '4': [
    [0,       0],
    [5000000, 10.9],
    [48200000, 57.8],
    [52700000, 58.3],
    [186150000, 203.3],
    [191154276, 214.0],
  ],
  '5': [
    [0,       0],
    [5000000, 10.9],
    [46100000, 55.8],
    [50700000, 56.3],
    [175920000, 193.2],
    [180915260, 204.0],
  ],
  '6': [
    [0,       0],
    [5000000, 10.8],
    [58700000, 69.1],
    [63300000, 69.6],
    [166120000, 181.2],
    [171115067, 192.0],
  ],
  '7': [
    [0,       0],
    [5000000, 11.3],
    [58100000, 71.1],
    [61700000, 71.6],
    [154140000, 175.7],
    [159138663, 187.0],
  ],
  '8': [
    [0,       0],
    [5000000, 11.1],
    [43200000, 53.3],
    [48100000, 53.8],
    [141360000, 157.0],
    [146364022, 168.0],
  ],
  '9': [
    [0,       0],
    [5000000, 12.5],
    [47300000, 65.3],
    [65900000, 65.8],  // wide centromere + heterochromatin
    [136210000, 153.6],
    [141213431, 166.0],
  ],
  '10': [
    [0,       0],
    [5000000, 12.8],
    [38000000, 54.9],
    [42300000, 55.4],
    [130530000, 168.3],
    [135534747, 181.0],
  ],
  '11': [
    [0,       0],
    [5000000, 11.2],
    [51600000, 63.3],
    [55700000, 63.8],
    [130010000, 146.8],
    [135006516, 158.0],
  ],
  '12': [
    [0,       0],
    [5000000, 12.5],
    [33300000, 47.8],
    [38200000, 48.3],
    [128850000, 161.3],
    [133851895, 174.0],
  ],
  '13': [
    // acrocentric: p-arm ≈ 0 recombination
    [0,         0],
    [19500000,  0.5],
    [110170000, 112.6],
    [115169878, 125.0],
  ],
  '14': [
    [0,         0],
    [19100000,  0.5],
    [102350000, 107.2],
    [107349540, 120.0],
  ],
  '15': [
    [0,         0],
    [20700000,  0.5],
    [97530000,  124.9],
    [102531392, 141.0],
  ],
  '16': [
    [0,       0],
    [5000000, 13.9],
    [34600000, 54.9],
    [38600000, 55.4],
    [85350000, 120.2],
    [90354753, 134.0],
  ],
  '17': [
    [0,       0],
    [5000000, 14.7],
    [22200000, 39.9],
    [25800000, 40.4],
    [76200000, 114.4],
    [81195210, 129.0],
  ],
  '18': [
    [0,       0],
    [5000000, 13.8],
    [15400000, 28.1],
    [19000000, 28.6],
    [73080000, 103.1],
    [78077248, 117.0],
  ],
  '19': [
    [0,       0],
    [5000000, 16.6],
    [24400000, 48.7],
    [28600000, 49.2],
    [54130000, 91.5],
    [59128983, 108.0],
  ],
  '20': [
    [0,       0],
    [5000000, 15.5],
    [25600000, 47.5],
    [29400000, 48.0],
    [58030000, 92.5],
    [63025520, 108.0],
  ],
  '21': [
    [0,        0],
    [14300000, 0.5],
    [43130000, 46.9],
    [48129895, 63.0],
  ],
  '22': [
    [0,        0],
    [17900000, 0.5],
    [46300000, 54.9],
    [51304566, 74.0],
  ],
  'X': [
    [0,       0],
    [5000000, 11.2],
    [58100000, 70.7],
    [63000000, 71.2],
    [150270000, 168.8],
    [155270560, 180.0],
  ],
}

/**
 * Interpolate cumulative cM at a given bp position on a chromosome.
 * Uses linear interpolation between anchor points.
 */
function bpToCm(chromosome, bp) {
  const anchors = ANCHORS[String(chromosome)]
  if (!anchors) return 0

  const first = anchors[0]
  const last  = anchors[anchors.length - 1]

  if (bp <= first[0]) return first[1]
  if (bp >= last[0])  return last[1]

  // Binary search for surrounding anchor pair
  let lo = 0
  let hi = anchors.length - 1
  while (lo < hi - 1) {
    const mid = (lo + hi) >> 1
    if (anchors[mid][0] <= bp) lo = mid
    else hi = mid
  }

  const [x0, y0] = anchors[lo]
  const [x1, y1] = anchors[hi]
  const t = (bp - x0) / (x1 - x0)
  return y0 + t * (y1 - y0)
}

/**
 * cM length of a segment [startBp, endBp] on a chromosome.
 */
export function segmentCm(chromosome, startBp, endBp) {
  return Math.max(0, bpToCm(chromosome, endBp) - bpToCm(chromosome, startBp))
}

/**
 * Total cM length of the chromosome (for coverage % calculation).
 */
export function chromosomeTotalCm(chromosome) {
  const anchors = ANCHORS[String(chromosome)]
  if (!anchors) return 0
  return anchors[anchors.length - 1][1]
}
