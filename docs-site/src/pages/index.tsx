import {Redirect} from '@docusaurus/router';
import useBaseUrl from '@docusaurus/useBaseUrl';

// Trang gốc chuyển thẳng vào phần giới thiệu Lenxy SMP.
export default function Home() {
  return <Redirect to={useBaseUrl('/spa/')} />;
}
