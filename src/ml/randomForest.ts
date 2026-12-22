/** Random Forest Regression: bootstrapped CART trees with random feature subsets. */

type Node = { value: number } | { feature: number; threshold: number; left: Node; right: Node };

export interface ForestOptions {
  trees?: number;
  maxDepth?: number;
  minLeaf?: number;
  featuresPerSplit?: number;
  seed?: number;
}

/** Small seeded PRNG so training is reproducible. */
export function mulberry32(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const mean = (ys: number[], idx: number[]) => idx.reduce((s, i) => s + ys[i], 0) / idx.length;

export class RandomForestRegressor {
  private roots: Node[] = [];

  constructor(private options: ForestOptions = {}) {}

  fit(X: number[][], y: number[]) {
    const { trees = 40, seed = 42 } = this.options;
    const rand = mulberry32(seed);
    this.roots = Array.from({ length: trees }, () => {
      const sample = Array.from({ length: X.length }, () => Math.floor(rand() * X.length));
      return this.grow(X, y, sample, 0, rand);
    });
    return this;
  }

  predict(row: number[]) {
    let sum = 0;
    for (let node of this.roots) {
      while ("feature" in node) node = row[node.feature] <= node.threshold ? node.left : node.right;
      sum += node.value;
    }
    return sum / this.roots.length;
  }

  private grow(X: number[][], y: number[], idx: number[], depth: number, rand: () => number): Node {
    const { maxDepth = 10, minLeaf = 4 } = this.options;
    const nFeatures = X[0].length;
    const perSplit = this.options.featuresPerSplit ?? Math.max(1, Math.ceil((nFeatures * 2) / 3));
    if (depth >= maxDepth || idx.length < minLeaf * 2) return { value: mean(y, idx) };

    const features = Array.from({ length: nFeatures }, (_, i) => i)
      .map((f) => ({ f, key: rand() }))
      .sort((a, b) => a.key - b.key)
      .slice(0, perSplit)
      .map((o) => o.f);

    let best: { feature: number; threshold: number; score: number } | null = null;
    let totalSum = 0;
    for (const i of idx) totalSum += y[i];

    for (const feature of features) {
      const sorted = [...idx].sort((a, b) => X[a][feature] - X[b][feature]);
      let leftSum = 0;
      for (let k = 0; k < sorted.length - 1; k++) {
        leftSum += y[sorted[k]];
        const nLeft = k + 1;
        const nRight = sorted.length - nLeft;
        const here = X[sorted[k]][feature];
        const next = X[sorted[k + 1]][feature];
        if (nLeft < minLeaf || nRight < minLeaf || here === next) continue;
        // Maximising this is equivalent to minimising the children's squared error.
        const score = leftSum ** 2 / nLeft + (totalSum - leftSum) ** 2 / nRight;
        if (!best || score > best.score) best = { feature, threshold: (here + next) / 2, score };
      }
    }
    if (!best) return { value: mean(y, idx) };

    const { feature, threshold } = best;
    return {
      feature,
      threshold,
      left: this.grow(X, y, idx.filter((i) => X[i][feature] <= threshold), depth + 1, rand),
      right: this.grow(X, y, idx.filter((i) => X[i][feature] > threshold), depth + 1, rand),
    };
  }
}
