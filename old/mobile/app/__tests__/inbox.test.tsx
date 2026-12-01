import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { conversation, draft, fakeInbox, message } from '@/test/fake-inbox';
import { fakeMachine, pairedSecrets } from '@/test/fake-machine';
import { fakeApi, makePairing, memorySecrets, renderScreen } from '@/test/helpers';
import InboxScreen from '../(tabs)/inbox';
import ChatScreen from '../inbox/[id]';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush }),
  useLocalSearchParams: () => ({ id: 'c1' }),
  Stack: { Screen: () => null },
}));
beforeEach(() => { mockPush.mockClear(); });

/** Paired with every scope unless told otherwise. */
function setup(inbox = fakeInbox(), scopes: string[] = ['read', 'approve', 'reply']) {
  const m = fakeMachine({ handle: inbox.handle });
  const secrets = pairedSecrets();
  const info = JSON.parse(secrets['agenticos.device.machine']);
  secrets['agenticos.device.machine'] = JSON.stringify({ ...info, scopes });
  const api = fakeApi();
  const pairing = makePairing(api, { secrets: memorySecrets(secrets), fetch: m.fetchImpl });
  const paths = () => m.calls.map((c) => `${c.method} ${new URL(c.url).pathname}${new URL(c.url).search}`);
  return { m, inbox, api, pairing, paths };
}

describe('Hộp thư tab', () => {
  it('lists chats with the label the computer computed, filters, and opens a chat full screen', async () => {
    const s = setup(fakeInbox({ conversations: [conversation(), conversation({ id: 'c2', title: 'Anh Minh', unread: false, waiting: false, label: 'active', pendingDrafts: 0 })] }));
    await renderScreen(<InboxScreen />, { api: s.api, pairing: s.pairing });
    expect(await screen.findByText('Chị Lan')).toBeTruthy();
    expect(screen.getByTestId('label-c1')).toHaveTextContent('Chờ bạn duyệt');
    expect(screen.getByTestId('label-c2')).toHaveTextContent('Bot đang chăm');

    await fireEvent.press(screen.getByTestId('filter-unread'));
    await waitFor(() => expect(screen.queryByText('Anh Minh')).toBeNull());
    expect(s.paths()).toContain('GET /mobile/inbox?filter=unread');

    await fireEvent.press(await screen.findByTestId('conversation-c1'));
    expect(mockPush).toHaveBeenCalledWith('/inbox/c1');
  });

  it('not paired: asks to pair', async () => {
    await renderScreen(<InboxScreen />);
    expect(await screen.findByText('Ghép điện thoại với máy tính ở nhà để đọc và trả lời tin của khách.')).toBeTruthy();
  });
});

describe('one chat', () => {
  it('shows the history and the bot draft; Gửi approves exactly the revision shown', async () => {
    const s = setup();
    await renderScreen(<ChatScreen />, { api: s.api, pairing: s.pairing });
    expect(await screen.findByText('Áo len còn size M không?')).toBeTruthy();
    expect(await screen.findByTestId('draft-text')).toHaveTextContent('Dạ còn size M ạ');
    expect(screen.getByTestId('mode-draft').props.accessibilityState).toMatchObject({ checked: true });

    await fireEvent.press(screen.getByTestId('draft-send'));
    expect(await screen.findByText('Đã duyệt. Máy ở nhà đang gửi cho khách.')).toBeTruthy();
    expect(s.inbox.state.approved).toEqual([{ id: 'd1', revision: 1, text: 'Dạ còn size M ạ' }]);
    await waitFor(() => expect(screen.queryByTestId('draft-card')).toBeNull());
  });

  it('a draft replaced meanwhile: the computer refuses, the phone says so and shows the newer one; nothing old is sent', async () => {
    const s = setup();
    await renderScreen(<ChatScreen />, { api: s.api, pairing: s.pairing });
    expect(await screen.findByTestId('draft-text')).toHaveTextContent('Dạ còn size M ạ');
    s.inbox.state.draft = draft({ revision: 2, text: 'Dạ còn size M, giá 350k ạ' }); // edited on the computer
    await fireEvent.press(screen.getByTestId('draft-send'));
    expect(await screen.findByText('Nháp đã được sửa hoặc thay bằng bản mới hơn. Đã tải bản mới, xem lại rồi duyệt.')).toBeTruthy();
    expect(await screen.findByText('Dạ còn size M, giá 350k ạ')).toBeTruthy();
    expect(s.inbox.state.approved).toEqual([]);
    await fireEvent.press(screen.getByTestId('draft-send'));
    await waitFor(() => expect(s.inbox.state.approved).toEqual([{ id: 'd1', revision: 2, text: 'Dạ còn size M, giá 350k ạ' }]));
  });

  it('Sửa rồi gửi sends the edited text', async () => {
    const s = setup();
    await renderScreen(<ChatScreen />, { api: s.api, pairing: s.pairing });
    await fireEvent.press(await screen.findByTestId('draft-edit'));
    await fireEvent.changeText(screen.getByTestId('draft-input'), 'Dạ còn size M và L ạ');
    await fireEvent.press(screen.getByTestId('draft-send'));
    await waitFor(() => expect(s.inbox.state.approved).toEqual([{ id: 'd1', revision: 2, text: 'Dạ còn size M và L ạ' }]));
  });

  it('Bỏ discards the draft and sends nothing', async () => {
    const t = setup();
    await renderScreen(<ChatScreen />, { api: t.api, pairing: t.pairing });
    await fireEvent.press(await screen.findByTestId('draft-discard'));
    expect(await screen.findByText('Đã bỏ nháp.')).toBeTruthy();
    expect(t.inbox.state.discarded).toEqual(['d1']);
    expect(t.inbox.state.approved).toEqual([]);
  });

  it('the owner types a reply; a retry after an error reuses the same request id, so one message only', async () => {
    const s = setup(fakeInbox({ draft: null }));
    s.inbox.state.failSend = 1;
    await renderScreen(<ChatScreen />, { api: s.api, pairing: s.pairing });
    await fireEvent.changeText(await screen.findByTestId('composer-input'), 'Dạ shop ở 12 Lê Lợi ạ');
    await fireEvent.press(screen.getByTestId('composer-send'));
    expect(await screen.findByText(/Bấm Gửi để thử lại/)).toBeTruthy();
    await fireEvent.press(screen.getByTestId('composer-send'));
    await waitFor(() => expect(s.inbox.state.sent.size).toBe(1));
    const sends = s.m.calls.filter((c) => c.url.endsWith('/send'));
    expect(sends).toHaveLength(2);
    expect((sends[0]!.body as { clientRequestId: string }).clientRequestId).toBe((sends[1]!.body as { clientRequestId: string }).clientRequestId);
    expect(await screen.findByText('Đã gửi cho máy ở nhà.')).toBeTruthy();
    expect(screen.getByTestId('composer-input').props.value).toBe('');
  });

  it('a phone without the approve and reply scopes sees the draft but cannot act', async () => {
    const s = setup(fakeInbox(), ['read']);
    await renderScreen(<ChatScreen />, { api: s.api, pairing: s.pairing });
    expect(await screen.findByTestId('draft-text')).toBeTruthy();
    expect(screen.queryByTestId('draft-send')).toBeNull();
    expect(screen.getByText('Điện thoại này chỉ được xem, không được duyệt nháp.')).toBeTruthy();
    expect(screen.queryByTestId('composer-input')).toBeNull();
    expect(screen.getByText('Điện thoại này không được trả lời khách. Cấp quyền trả lời trên máy tính.')).toBeTruthy();
  });

  it('changes the bot mode from the top of the chat', async () => {
    const s = setup();
    await renderScreen(<ChatScreen />, { api: s.api, pairing: s.pairing });
    await fireEvent.press(await screen.findByTestId('mode-off'));
    expect(await screen.findByText('Đã đổi: Tắt bot.')).toBeTruthy();
    expect(s.inbox.state.mode).toBe('off');
    expect(screen.getByTestId('mode-off').props.accessibilityState).toMatchObject({ checked: true });
  });

  it('marks who wrote each outgoing message (bot, you, sent outside the app)', async () => {
    const s = setup(fakeInbox({
      draft: null,
      messages: [
        message(),
        message({ id: 'm2', direction: 'out', senderRole: 'agent', text: 'Dạ còn ạ', sentAt: '2026-11-27T09:01:00.000Z' }),
        message({ id: 'm3', direction: 'out', senderRole: 'self', text: 'Em gửi ảnh nhé', sentAt: '2026-11-27T09:02:00.000Z' }),
      ],
    }));
    await renderScreen(<ChatScreen />, { api: s.api, pairing: s.pairing });
    expect(await screen.findByText('Dạ còn ạ')).toBeTruthy();
    expect(screen.getByText('Bot')).toBeTruthy();
    expect(screen.getByText('Gửi ngoài app')).toBeTruthy();
  });
});
