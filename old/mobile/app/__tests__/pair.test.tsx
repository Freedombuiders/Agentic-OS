import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { CloudError } from '@/api/errors';
import { DEVICE_TOKEN, TUNNEL, fakeMachine, machine, ticket } from '@/test/fake-machine';
import { fakeApi, makePairing, memorySecrets, renderScreen } from '@/test/helpers';
import PairScreen from '../pair';

const mockBack = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), back: mockBack, canGoBack: () => true }), Stack: { Screen: () => null } }));
beforeEach(() => { mockBack.mockClear(); });

describe('Pair screen', () => {
  it('lists the account\'s computers; one with its phone link off cannot be picked', async () => {
    const api = fakeApi({ listMachines: async () => ({ items: [machine(), machine({ id: 'mac_2', label: 'Laptop', online: false, tunnelUrl: null })] }) });
    await renderScreen(<PairScreen />, { api });
    expect(await screen.findByText('Máy ở tiệm')).toBeTruthy();
    expect(screen.getByText('Đang bật kết nối điện thoại')).toBeTruthy();
    expect(screen.getByText('Chưa bật kết nối điện thoại')).toBeTruthy();
    expect(screen.getByTestId('pair-mac_2').props.accessibilityState.disabled).toBe(true);
    expect(screen.getByTestId('pair-mac_1').props.accessibilityLabel).toBe('Ghép với Máy ở tiệm');
  });

  it('pairs with the chosen computer through its tunnel and keeps the device token in secure storage', async () => {
    const m = fakeMachine();
    const requestPairTicket = jest.fn(async () => ticket());
    const api = fakeApi({ listMachines: async () => ({ items: [machine()] }), requestPairTicket });
    const secrets = memorySecrets();
    const pairing = makePairing(api, { secrets, fetch: m.fetchImpl });
    await renderScreen(<PairScreen />, { api, pairing });
    await fireEvent.press(await screen.findByTestId('pair-mac_1'));
    await waitFor(() => expect(pairing.getState().status).toBe('paired'));
    expect(requestPairTicket).toHaveBeenCalledWith('mac_1');
    expect(m.calls[0]!.url).toBe(`${TUNNEL}/mobile/pair`);
    expect(secrets.values.get('agenticos.device.token')).toBe(DEVICE_TOKEN);
    expect(mockBack).toHaveBeenCalled();
  });

  it('says what went wrong when the computer\'s phone link is off', async () => {
    const api = fakeApi({
      listMachines: async () => ({ items: [machine()] }),
      requestPairTicket: async () => { throw new CloudError('bad_request', 409, 'machine_offline'); },
    });
    await renderScreen(<PairScreen />, { api });
    await fireEvent.press(await screen.findByTestId('pair-mac_1'));
    expect(await screen.findByTestId('pair-error')).toHaveTextContent('Máy này chưa bật kết nối điện thoại', { exact: false });
  });

  it('empty and offline states', async () => {
    await renderScreen(<PairScreen />, { api: fakeApi({ listMachines: async () => ({ items: [] }) }) });
    expect(await screen.findByText('Chưa có máy nào')).toBeTruthy();
  });

  it('a failed list shows a retry', async () => {
    const listMachines = jest.fn().mockRejectedValueOnce(new CloudError('network')).mockResolvedValueOnce({ items: [machine()] });
    await renderScreen(<PairScreen />, { api: fakeApi({ listMachines }) });
    expect(await screen.findByText('Không tải được danh sách máy')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('retry'));
    expect(await screen.findByText('Máy ở tiệm')).toBeTruthy();
  });
});
