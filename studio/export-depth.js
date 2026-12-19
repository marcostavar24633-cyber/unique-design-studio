// Report the delivered page, even if a different depth mode is currently selected.
export function exportDepthStatus(html) {
  if (html.includes('<div class="photo-view"') && html.includes('new T.WebGLRenderer(')) {
    return 'В HTML встроена вращаемая 3D-галерея. При недоступности WebGL используется CSS-проекция.';
  }
  if (html.includes('--uds-depth-mode:')) {
    return 'В HTML есть CSS-рельеф. Интерактивная 3D-галерея не включена.';
  }
  return 'В HTML нет встроенной 3D-галереи и рельефа поверхностей.';
}
