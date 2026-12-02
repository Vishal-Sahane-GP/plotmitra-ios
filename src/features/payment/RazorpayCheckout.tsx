import { useRef } from 'react';
import { ActivityIndicator, Linking, Modal, StyleSheet, View } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';

export type RazorpayOptions = {
  key: string;
  amount: number;
  currency: string;
  order_id: string;
  name: string;
  description: string;
  theme?: { color: string };
  prefill?: { contact?: string };
};
export type RazorpaySuccess = { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string };

/** `intent://pay?...#Intent;scheme=upi;package=com.x;end` → `upi://pay?...` */
function intentToUrl(url: string) {
  const m = url.match(/^intent:\/\/(.*)#Intent;(.*)end$/);
  if (!m) return url;
  const scheme = m[2].match(/scheme=([^;]+)/)?.[1];
  return scheme ? `${scheme}://${m[1]}` : url;
}

const html = (o: RazorpayOptions) => `<!doctype html><html><head>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<script src="https://checkout.razorpay.com/v1/checkout.js"></script></head>
<body style="margin:0;background:transparent">
<script>
  function post(m){ window.ReactNativeWebView.postMessage(JSON.stringify(m)); }
  try {
    var options = ${JSON.stringify(o)};
    options.webview_intent = true;
    options.handler = function (r) { post({ type: 'success', data: r }); };
    options.modal = { ondismiss: function () { post({ type: 'dismiss' }); } };
    var rzp = new Razorpay(options);
    rzp.on('payment.failed', function (e) { post({ type: 'failed', error: (e && e.error && e.error.description) || 'Payment failed' }); });
    rzp.open();
  } catch (e) { post({ type: 'error', error: String(e) }); }
</script></body></html>`;

/**
 * Razorpay Standard Checkout inside a WebView. UPI app links (upi://, intent://, tez://…) are
 * handed to Android so PhonePe / GPay / Paytm open directly.
 */
export function RazorpayCheckout({ options, onResult }: {
  options: RazorpayOptions | null;
  onResult: (r: { ok: true; data: RazorpaySuccess } | { ok: false; cancelled: boolean; error?: string }) => void;
}) {
  const done = useRef(false);
  if (!options) return null;
  done.current = false;

  const finish: typeof onResult = (r) => {
    if (done.current) return;
    done.current = true;
    onResult(r);
  };

  const onMessage = (e: WebViewMessageEvent) => {
    try {
      const msg = JSON.parse(e.nativeEvent.data);
      if (msg.type === 'success') finish({ ok: true, data: msg.data });
      else if (msg.type === 'dismiss') finish({ ok: false, cancelled: true });
      else if (msg.type === 'failed' || msg.type === 'error') finish({ ok: false, cancelled: false, error: msg.error });
    } catch { /* ignore */ }
  };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={() => finish({ ok: false, cancelled: true })}>
      <View style={s.wrap}>
        <WebView
          source={{ html: html(options), baseUrl: 'https://plotmitra.geopulsea.com' }}
          onMessage={onMessage}
          javaScriptEnabled
          domStorageEnabled
          setSupportMultipleWindows={false}
          originWhitelist={['*']}
          style={s.web}
          startInLoadingState
          renderLoading={() => <View style={s.loading}><ActivityIndicator size="large" color="#fff" /></View>}
          onShouldStartLoadWithRequest={(req) => {
            const url = req.url;
            if (/^(https?|about|data|blob):/i.test(url)) return true;
            Linking.openURL(intentToUrl(url)).catch(() => {});
            return false;
          }}
          onError={() => finish({ ok: false, cancelled: false, error: 'Could not load payment gateway. Check your internet and try again.' })}
        />
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)' },
  web: { flex: 1, backgroundColor: 'transparent' },
  loading: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
});
