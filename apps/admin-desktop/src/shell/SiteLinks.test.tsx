import { fireEvent, render, screen } from '@testing-library/react';
import { SITES } from '../env';
import { SiteLinks } from './SiteLinks';

it('öffnet je Knopf die richtige Website im Browser', () => {
  const open = vi.spyOn(window, 'open').mockReturnValue(null);
  render(<SiteLinks />);
  for (const [name, url] of [['Staging', SITES.staging], ['Beta', SITES.beta], ['Live', SITES.live]] as const) {
    fireEvent.click(screen.getByRole('button', { name: new RegExp(name) }));
    expect(open).toHaveBeenLastCalledWith(url, '_blank', 'noopener');
  }
  open.mockRestore();
});
