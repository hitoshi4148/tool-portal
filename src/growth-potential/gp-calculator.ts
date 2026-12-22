export interface GpGrassParams {
  grassName: string;
  optimum: number;
  variance: number;
}

export const WARM_GRASS_GP_PARAMS: Record<
  string,
  { optimum: number; variance: number }
> = {
  "未指定(C4)": { optimum: 31, variance: 7 },
  ノシバ: { optimum: 30, variance: 6 },
  高麗芝: { optimum: 30, variance: 6 },
  バミューダ: { optimum: 31, variance: 6 },
  パスパラム: { optimum: 31, variance: 6 },
  "Unspecified (C4)": { optimum: 31, variance: 7 },
  Bermudagrass: { optimum: 31, variance: 6 },
  Zoysiagrass: { optimum: 30, variance: 6 },
  "Seashore paspalum": { optimum: 31, variance: 6 },
  "St. Augustinegrass": { optimum: 31, variance: 7 },
  Centipedegrass: { optimum: 30, variance: 6 },
};

export const COOL_GRASS_GP_PARAMS: Record<
  string,
  { optimum: number; variance: number }
> = {
  "未指定(C3)": { optimum: 20, variance: 5.5 },
  ベントグラス: { optimum: 20, variance: 10 },
  クリーピングベントグラス: { optimum: 22.5, variance: 7.5 },
  ペレニアルライグラス: { optimum: 25, variance: 5 },
  ケンタッキーブルーグラス: { optimum: 22.5, variance: 7.5 },
  トールフェスク: { optimum: 25, variance: 5 },
  "Unspecified (C3)": { optimum: 20, variance: 5.5 },
  "Creeping bentgrass": { optimum: 22.5, variance: 7.5 },
  "Annual bluegrass": { optimum: 20, variance: 10 },
  "Perennial ryegrass": { optimum: 25, variance: 5 },
  "Kentucky bluegrass": { optimum: 22.5, variance: 7.5 },
  "Tall fescue": { optimum: 25, variance: 5 },
  "Fine fescue": { optimum: 20, variance: 5.5 },
};

export function calculateGrowthPotential(
  temperature: number,
  optimum: number,
  variance: number
): number {
  if (variance === 0) {
    return temperature === optimum ? 1 : 0;
  }

  const gp = Math.exp(-0.5 * Math.pow((temperature - optimum) / variance, 2));
  return Math.max(0, Math.min(1, gp));
}

export function resolveWarmGpParams(warmGrass: string): GpGrassParams {
  const params =
    WARM_GRASS_GP_PARAMS[warmGrass] ?? WARM_GRASS_GP_PARAMS["未指定(C4)"];
  return { grassName: warmGrass, ...params };
}

export function resolveCoolGpParams(coolGrass: string): GpGrassParams {
  const params =
    COOL_GRASS_GP_PARAMS[coolGrass] ?? COOL_GRASS_GP_PARAMS["未指定(C3)"];
  return { grassName: coolGrass, ...params };
}

export function resolveGpGrassParams(
  greenType: string,
  warmGrass: string,
  coolGrass: string
): GpGrassParams {
  if (greenType === "寒地型") {
    return resolveCoolGpParams(coolGrass);
  }

  return resolveWarmGpParams(warmGrass);
}

export function calculateMonthlyGp(
  monthlyTemperatures: Array<number | null>,
  optimum: number,
  variance: number
): Array<number | null> {
  return monthlyTemperatures.map((temp) =>
    temp === null || Number.isNaN(temp)
      ? null
      : calculateGrowthPotential(temp, optimum, variance)
  );
}

export interface GpSeriesResult {
  key: string;
  label: string;
  grassName: string;
  optimum: number;
  variance: number;
  monthlyGp: Array<number | null>;
}

const WARM_DEFAULT = "未指定(C4)";
const COOL_DEFAULT = "未指定(C3)";
const WARM_DEFAULT_EN = "Unspecified (C4)";
const COOL_DEFAULT_EN = "Unspecified (C3)";

export function buildGpSeriesList(
  warmGrass: string,
  coolGrass: string,
  monthlyTemperatures: Array<number | null>,
  locale: "ja" | "en" = "ja"
): GpSeriesResult[] {
  const series: GpSeriesResult[] = [];
  const warmDefault = locale === "en" ? WARM_DEFAULT_EN : WARM_DEFAULT;
  const coolDefault = locale === "en" ? COOL_DEFAULT_EN : COOL_DEFAULT;
  const warmPrefix = locale === "en" ? "Warm-season" : "暖地型";
  const coolPrefix = locale === "en" ? "Cool-season" : "寒地型";

  const appendSeries = (
    key: string,
    label: string,
    params: GpGrassParams
  ) => {
    series.push({
      key,
      label,
      grassName: params.grassName,
      optimum: params.optimum,
      variance: params.variance,
      monthlyGp: calculateMonthlyGp(
        monthlyTemperatures,
        params.optimum,
        params.variance
      ),
    });
  };

  appendSeries(
    "warm",
    `${warmPrefix}: ${warmGrass}`,
    resolveWarmGpParams(warmGrass)
  );
  appendSeries(
    "cool",
    `${coolPrefix}: ${coolGrass}`,
    resolveCoolGpParams(coolGrass)
  );

  if (warmGrass !== warmDefault) {
    appendSeries(
      "warmDefault",
      warmDefault,
      resolveWarmGpParams(warmDefault)
    );
  }

  if (coolGrass !== coolDefault) {
    appendSeries(
      "coolDefault",
      coolDefault,
      resolveCoolGpParams(coolDefault)
    );
  }

  return series;
}
