export async function downloadVideoFile(
  videoUrl: string,
  suggestedName?: string
): Promise<'downloaded' | 'opened'> {
  const safeBase = (suggestedName || 'global-video')
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 40);
  const extMatch = videoUrl.split('?')[0].match(/\.(mp4|webm|mov|m4v)$/i);
  const ext = extMatch ? extMatch[1].toLowerCase() : 'mp4';
  const filename = `${safeBase || 'global-video'}.${ext}`;

  try {
    const response = await fetch(videoUrl);
    if (!response.ok) {
      throw new Error('Failed to fetch video stream');
    }
    const blob = await response.blob();
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 15_000);
    return 'downloaded';
  } catch {
    const link = document.createElement('a');
    link.href = videoUrl;
    link.download = filename;
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();
    link.remove();
    return 'opened';
  }
}
