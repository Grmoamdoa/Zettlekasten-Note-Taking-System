export type CenteredNavigationCollisionInput = {
  viewportWidth: number;
  naturalClusterWidth: number;
  obstacleLeft: number;
  clearance?: number;
};

export const centeredNavigationCollides = ({
  viewportWidth,
  naturalClusterWidth,
  obstacleLeft,
  clearance = 12,
}: CenteredNavigationCollisionInput) => {
  if (viewportWidth <= 0 || naturalClusterWidth <= 0 || obstacleLeft <= 0) return false;
  const naturalClusterRight = viewportWidth / 2 + naturalClusterWidth / 2;
  return naturalClusterRight + clearance > obstacleLeft;
};

export type NavigationSheetConstraintInput = {
  naturalLeft: number;
  naturalWidth: number;
  sheetRight: number;
  rightBoundary: number;
  clearance?: number;
};

export type NavigationSheetConstraint = {
  left: number;
  width: number;
  adjusted: boolean;
};

/** Keep the directory at its natural centered position until the sheet reaches it. */
export const constrainNavigationAroundSheet = ({
  naturalLeft,
  naturalWidth,
  sheetRight,
  rightBoundary,
  clearance = 18,
}: NavigationSheetConstraintInput): NavigationSheetConstraint => {
  const safeLeft = sheetRight + clearance;
  if (naturalLeft >= safeLeft) return { left: naturalLeft, width: naturalWidth, adjusted: false };

  const left = safeLeft;
  const width = Math.max(0, Math.min(naturalWidth, rightBoundary - left));
  return { left, width, adjusted: true };
};
