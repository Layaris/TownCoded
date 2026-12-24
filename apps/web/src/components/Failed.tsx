import { useLang } from '../i18n';

/** In place of a list that did not arrive: "there is nothing" would be false. */
export function Failed({ onRetry, why }: { onRetry: () => void; why?: string | null }) {
  const { t } = useLang();
  return (
    <div className="panel empty" role="alert">
      <p style={{ margin: '0 0 10px' }}>{why ?? t.common.failed}</p>
      <button className="btn small" onClick={onRetry}>{t.common.retry}</button>
    </div>
  );
}
