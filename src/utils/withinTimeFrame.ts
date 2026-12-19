export default function withinTimeFrame(timestamp: number, hours: number = 1) {
  if (!Number.isFinite(timestamp)) return false;
  const age = Date.now() / 1000 - timestamp;
  return age >= 0 && age < hours * 3600;
}
