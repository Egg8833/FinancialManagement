/** 到期提示文字;daysLeft 為日曆天差(見 daysBetween),0 = 今天,負數 = 已逾期 */
export function dueText(daysLeft: number): string {
  if (daysLeft < 0) return `已逾期 ${-daysLeft} 天`;
  if (daysLeft === 0) return '今天到期';
  return `將於 ${daysLeft} 天後到期`;
}
