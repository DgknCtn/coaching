/** Parmak bu hızla bırakılınca hareketin duracağı yere kadarki yol (iOS'un kaydırma sürtünmesi). */
export function project(velocity: number): number {
  'worklet'
  const deceleration = 0.998
  return ((velocity / 1000) * deceleration) / (1 - deceleration)
}

/** Sınırın ötesine çekilen yol: uzaklaştıkça direnir. */
export function rubberband(overshoot: number, size: number): number {
  'worklet'
  return (overshoot * size * 0.55) / (size + 0.55 * Math.abs(overshoot))
}
