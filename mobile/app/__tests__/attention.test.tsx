import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { fakeInbox } from '@/test/fake-inbox';
import { attentionItem, fakeMachine, machine, pairedSecrets } from '@/test/fake-machine';
import { fakeApi, makePairing, memorySecrets, renderScreen } from '@/test/helpers';
import AttentionScreen from '../(tabs)/index';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }), Stack: { Screen: () => null } }));
beforeEach(() => { mockPush.mockClear(); });

describe('Cần bạn tab', () => {
  it('not paired: explains and offers to pair', async () => {
    await renderScreen(<AttentionScreen />);
    expect(await screen.findByText('Chưa ghép với máy ở nhà')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('go-pair'));
    expect(mockPush).toHaveBeenCalledWith('/pair');
  });

  it('paired: shows the computer\'s list, read only', async () => {
    const m = fakeMachine({ items: [attentionItem(), attentionItem({ key: 'module:care:draft:4', kind: 'module', title: 'Nháp trả lời chị Hoa', detail: 'Chờ duyệt', severity: 'warn' })] });
    const api = fakeApi();
    const pairing = makePairing(api, { secrets: memorySecrets(pairedSecrets()), fetch: m.fetchImpl });
    await renderScreen(<AttentionScreen />, { api, pairing });
    expect(await screen.findByText('Cần duyệt: bài đăng thứ Sáu')).toBeTruthy();
    expect(screen.getByText('Nháp trả lời chị Hoa')).toBeTruthy();
    expect(screen.getByText('Từ Máy ở tiệm')).toBeTruthy();
    expect(m.calls.map((c) => new URL(c.url).pathname)).toEqual(['/mobile/attention']);
  });

  it('computer offline: says so plainly after asking the cloud once, and can retry', async () => {
    const m = fakeMachine({ alive: [] });
    const getMachine = jest.fn(async () => machine());
    const api = fakeApi({ getMachine });
    const pairing = makePairing(api, { secrets: memorySecrets(pairedSecrets()), fetch: m.fetchImpl });
    await renderScreen(<AttentionScreen />, { api, pairing });
    expect(await screen.findByText('Máy ở nhà đang không trực tuyến')).toBeTruthy();
    expect(screen.queryByTestId('loading')).toBeNull();
    expect(getMachine).toHaveBeenCalledTimes(1);
    m.state.alive.add('https://quiet-river-1234.trycloudflare.com');
    await fireEvent.press(screen.getByTestId('retry'));
    expect(await screen.findByText('Cần duyệt: bài đăng thứ Sáu')).toBeTruthy();
  });

  it('revoked on the computer: back to the pairing prompt with a notice', async () => {
    const m = fakeMachine();
    m.state.revoked = true;
    const api = fakeApi();
    const pairing = makePairing(api, { secrets: memorySecrets(pairedSecrets()), fetch: m.fetchImpl });
    await renderScreen(<AttentionScreen />, { api, pairing });
    expect(await screen.findByText('Máy ở nhà đã thu hồi điện thoại này. Ghép lại nếu cần.')).toBeTruthy();
  });

  it('a draft item opens its chat; another item can be marked as seen', async () => {
    const inbox = fakeInbox();
    const m = fakeMachine({
      handle: inbox.handle,
      items: [
        attentionItem({ key: 'module:care:care:draft:c1', kind: 'module', title: 'Có nháp trả lời khách đang chờ duyệt', target: { type: 'conversation', conversationId: 'c1' } }),
        attentionItem({ key: 'module:learn:weekly', kind: 'module', title: 'Tổng kết tuần đã sẵn sàng', taskId: null }),
      ],
    });
    const api = fakeApi();
    const pairing = makePairing(api, { secrets: memorySecrets(pairedSecrets()), fetch: m.fetchImpl });
    await renderScreen(<AttentionScreen />, { api, pairing });
    await fireEvent.press(await screen.findByTestId('attention-module:care:care:draft:c1'));
    expect(mockPush).toHaveBeenCalledWith('/inbox/c1');
    expect(screen.queryByTestId('resolve-module:care:care:draft:c1')).toBeNull(); // a draft is approved in its chat
    await fireEvent.press(screen.getByTestId('resolve-module:learn:weekly'));
    await waitFor(() => expect(screen.queryByText('Tổng kết tuần đã sẵn sàng')).toBeNull());
    expect(inbox.state.resolved).toEqual(['module:learn:weekly']);
  });

  it('nothing waiting: an empty state', async () => {
    const m = fakeMachine({ items: [] });
    const api = fakeApi();
    const pairing = makePairing(api, { secrets: memorySecrets(pairedSecrets()), fetch: m.fetchImpl });
    await renderScreen(<AttentionScreen />, { api, pairing });
    expect(await screen.findByText('Không có việc nào cần bạn')).toBeTruthy();
  });
});
