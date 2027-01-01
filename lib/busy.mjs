// One of the busy processes of `gut quick --busy`. It works until who started it takes it away, or is gone itself.
function work() {
  if (!process.connected) process.exit()
  for (const end = Date.now() + 50; Date.now() < end; );
  setImmediate(work)
}
work()
