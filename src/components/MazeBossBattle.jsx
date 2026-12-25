import React from 'react';
import StringItemFetch from './StringItemFetch';

export default function MazeBossBattle({ is916Mode, setIs916Mode }) {
  return (
    <StringItemFetch
      is916Mode={is916Mode}
      setIs916Mode={setIs916Mode}
      fixedMode="boss"
      featureTitle="Nâng Cấp Đánh Boss"
      featureSubtitle="Vẽ đường nhặt đủ 3 nâng cấp để hạ Boss & giải cứu"
      storageNamespace="maze_boss_battle"
    />
  );
}
