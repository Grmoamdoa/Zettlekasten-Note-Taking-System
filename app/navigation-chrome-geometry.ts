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
