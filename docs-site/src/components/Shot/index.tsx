import React, {useState} from 'react';
import useDocusaurusContext from '@docusaurus/useDocusaurusContext';
import useBaseUrl from '@docusaurus/useBaseUrl';
import shots from '@site/src/data/shots.generated.json';
import styles from './styles.module.css';

// Ảnh chụp màn hình kèm chú thích đánh số. Ảnh + toạ độ do scripts/capture.mjs sinh (mỗi ngôn ngữ một ảnh, vì giao
// diện AIOS song ngữ). Ô chú thích vẽ bằng HTML đè lên ảnh: chữ sắc, đổi theo ngôn ngữ trang, rê chuột thì sáng ô.
type Box = {n: number; x: number; y: number; w: number; h: number; label: string};
type ShotData = {w: number; h: number; title?: string; caption?: string; boxes: Box[]};
type Db = Record<string, Record<string, ShotData>>;

export default function Shot({id, legend = true}: {id: string; legend?: boolean}): React.ReactNode {
  const {i18n} = useDocusaurusContext();
  const entry = (shots as Db)[id];
  const lang = entry?.[i18n.currentLocale] ? i18n.currentLocale : 'vi';
  const data = entry?.[lang];
  const src = useBaseUrl(`/img/shots/${lang}/${id}.jpg`);
  const [hot, setHot] = useState<number | null>(null);
  if (!data) {
    return <div className={styles.missing}>{i18n.currentLocale === 'en' ? 'Screenshot not captured yet' : 'Chưa chụp ảnh'}: <code>{id}</code></div>;
  }
  const pct = (v: number, of: number) => `${(v / of) * 100}%`;
  const hover = (n: number) => ({onMouseEnter: () => setHot(n), onMouseLeave: () => setHot(null)});
  return (
    <figure className={styles.figure}>
      <div className={styles.frame}>
        <img src={src} alt={data.title ?? id} loading="lazy" width={data.w} height={data.h} />
        {data.boxes.map((b) => (
          <div key={b.n} title={b.label} {...hover(b.n)} className={`${styles.box} ${hot === b.n ? styles.hot : ''}`}
            style={{left: pct(b.x, data.w), top: pct(b.y, data.h), width: pct(b.w, data.w), height: pct(b.h, data.h)}}>
            <span className={styles.badge}>{b.n}</span>
          </div>
        ))}
      </div>
      {data.caption && <figcaption className={styles.caption}>{data.caption}</figcaption>}
      {legend && data.boxes.length > 0 && (
        <ol className={styles.legend}>
          {data.boxes.map((b) => (
            <li key={b.n} {...hover(b.n)} className={hot === b.n ? styles.hotItem : ''}>
              <span className={styles.num}>{b.n}</span>
              <span>{b.label}</span>
            </li>
          ))}
        </ol>
      )}
    </figure>
  );
}
