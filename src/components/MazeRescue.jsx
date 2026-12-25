import React from 'react';
import StringItemFetch from './StringItemFetch';

export default function MazeRescue({ is916Mode, setIs916Mode }) {
  return (
    <StringItemFetch
      is916Mode={is916Mode}
      setIs916Mode={setIs916Mode}
      fixedMode="rescue"
      featureTitle="Giải Cứu Mê Cung"
      featureSubtitle="Kéo dây tìm đường cứu nhân vật, né cạm bẫy (3 máu)"
      storageNamespace="maze_rescue"
    />
  );
}
