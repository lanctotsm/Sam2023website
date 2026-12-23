type ContentMetricEvent =
  | { type: "image_view"; imageId: number }
  | { type: "post_read"; postId: number; seconds: number };

function send(event: ContentMetricEvent): void {
  void fetch("/api/content-metrics", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(event),
    credentials: "same-origin",
    // Lets a report sent while the page is closing finish.
    keepalive: true
  }).catch(() => {
    // Metrics are optional; a failed report must not affect the page.
  });
}

export function sendImageView(imageId: number): void {
  send({ type: "image_view", imageId });
}

export function sendPostReadTime(postId: number, seconds: number): void {
  send({ type: "post_read", postId, seconds });
}
