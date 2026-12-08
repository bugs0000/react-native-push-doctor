/**
 * `jest.mock('react-native-push-doctor', () => require('react-native-push-doctor/mock'))`
 * must not leave any runtime export of the main entry undefined.
 */
import * as main from '../index';
import * as mock from '../mock';

describe('mock parity with the main entry', () => {
  const runtime = Object.keys(main).filter(
    (k) => (main as Record<string, unknown>)[k] !== undefined
  );

  it.each(runtime)('mock exports %s with the same kind', (k) => {
    const real = (main as Record<string, unknown>)[k];
    const fake = (mock as Record<string, unknown>)[k];
    expect(fake).toBeDefined();
    expect(typeof fake).toBe(typeof real);
  });

  it('values that are data, not behaviour, are the real ones', () => {
    expect(mock.LIBRARY_VERSION).toBe(main.LIBRARY_VERSION);
    expect(mock.BASE_SEVERITY).toBe(main.BASE_SEVERITY);
    expect(mock.getBundledDataset().datasetVersion).toBe(
      main.getBundledDataset().datasetVersion
    );
    expect(mock.getDataset()).toEqual({
      dataset: mock.getBundledDataset(),
      source: 'bundled',
    });
  });

  it('PushDoctorError is the same class, so instanceof checks keep working', () => {
    const e = new mock.PushDoctorError('E_X', 'x');
    expect(e).toBeInstanceOf(main.PushDoctorError);
    expect(e.code).toBe('E_X');
  });
});
