export const getPhotoOrientationDimensions = (width, height, rotation = 0) => {
  if (![width, height, rotation].every(Number.isFinite)
    || width < 1 || height < 1 || ![0, 90, 180, 270].includes(rotation)) {
    throw new RangeError('Photo orientation dimensions are invalid.');
  }

  return rotation % 180 === 0
    ? { width, height }
    : { width: height, height: width };
};

export const getPhotoCropRect = (width, height, zoom = 1, centerX = 0.5, centerY = 0.5, aspectRatio = width / height) => {
  if (![width, height, zoom, centerX, centerY, aspectRatio].every(Number.isFinite)
    || width < 1 || height < 1 || zoom < 1 || zoom > 3 || aspectRatio <= 0) {
    throw new RangeError('Photo crop dimensions are invalid.');
  }

  const sourceAspect = width / height;
  const baseDimensions = sourceAspect === aspectRatio
    ? { width, height }
    : sourceAspect > aspectRatio
      ? { width: height * aspectRatio, height }
      : { width, height: width / aspectRatio };
  const baseWidth = baseDimensions.width;
  const baseHeight = baseDimensions.height;
  const cropWidth = baseWidth / zoom;
  const cropHeight = baseHeight / zoom;
  const x = Math.max(0, Math.min(width - cropWidth, centerX * width - cropWidth / 2));
  const y = Math.max(0, Math.min(height - cropHeight, centerY * height - cropHeight / 2));
  return { x, y, width: cropWidth, height: cropHeight };
};
