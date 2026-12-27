// When something breaks while a page is drawn, only that page is lost, and there is a way out of it.
import { Component, type ReactNode } from 'react';
import { RotateCcw } from 'lucide-react';
import { resetSettings } from '../lib/store.ts';
import { forgetLeft } from '../lib/way.ts';

/** `at`: the address that is shown. Another one is another try. */
export class Guard extends Component<{ at?: string; children: ReactNode }, { broken: boolean; at?: string }> {
  state = { broken: false, at: this.props.at };
  static getDerivedStateFromError = () => ({ broken: true });
  static getDerivedStateFromProps = (p: { at?: string }, s: { at?: string }) => (p.at === s.at ? null : { broken: false, at: p.at });
  render() {
    if (!this.state.broken) return this.props.children;
    return (
      <div className="page"><div className="empty" role="alert">
        <h1>This page could not be shown</h1>
        <div className="row wrap">
          <button className="btn main" onClick={() => this.setState({ broken: false })}><RotateCcw />Try again</button>
          <button className="btn" onClick={() => { resetSettings(); forgetLeft(); this.setState({ broken: false }); }}>Reset the settings</button>
        </div>
        <p className="muted">Your progress stays.</p>
      </div></div>
    );
  }
}
