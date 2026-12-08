// IncomingMessage 'close' also fires after a normal request body is consumed.
// Cancel work only on an aborted upload or a prematurely closed response.
export function requestAbortController(req, res) {
  const controller = new AbortController();
  req.once('aborted', () => controller.abort());
  res.once('close', () => {
    if (!res.writableEnded) controller.abort();
  });
  if (req.aborted) controller.abort();
  return controller;
}
