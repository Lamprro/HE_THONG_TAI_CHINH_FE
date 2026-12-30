type GateRow = Record<string, unknown> | undefined;

// The backend owns eligibility; the UI requires affirmative, current evidence.
export function forecastExecutionReady(preview: GateRow, requestKey: string, currentKey: string, previewSuccess: boolean, config: GateRow, configSuccess: boolean): boolean {
  return previewSuccess && preview?.status === 'SUCCEEDED' &&
    (preview.result_json as GateRow)?.eligible === true && requestKey === currentKey &&
    configSuccess && config?.providerConfigured === true;
}

export function validQuarterHorizon(value: number): boolean {
  return Number.isInteger(value) && value >= 1 && value <= 8;
}
