export const srtTimeToSeconds = (time) => {
  const [h, m, sMs] = time.split(":");
  const [s, ms] = sMs.split(",");
  return (
    parseInt(h) * 3600 +
    parseInt(m) * 60 +
    parseInt(s) +
    parseInt(ms) / 1000
  );
};
