// How each builder's name is written for the user.
const BUILDER_NAMES = {
    wix: 'Wix',
    squarespace: 'Squarespace',
    wordpress: 'WordPress',
};

// Shows one problem: what is wrong, who it affects, how to fix it, and where it is on the page.
// item: one problem from the report. band: 'first', 'next' or 'later'. builder: what the user picked.
export default function ProblemCard({ item, band, builder }) {
    // If the user picked a builder and there are steps written for it, use those instead of the general steps.
    const builderSteps = builder !== 'general' && item.builderNotes ? item.builderNotes[builder] : null;
    const steps = builderSteps || item.fixSteps;

    // The user picked a builder but nothing is written for it on this problem (link-name, button-name and
    // select-name are like this), so the card says so.
    const missingBuilderSteps = builder !== 'general' && !builderSteps;

    const places = item.affectedCount === 1 ? '1 place' : `${item.affectedCount} places`;

    return (
        <article className={`problem problem-${band}`}>
            <h3>{item.title}</h3>
            <p className="meta">
                Found in {places}. Effort to fix: {item.effort}.
            </p>

            <h4>What is wrong</h4>
            <p>{item.whatIsWrong}</p>

            <h4>Who it affects</h4>
            <p>{item.whoItAffects}</p>

            <h4>How to fix it</h4>
            {missingBuilderSteps && (
                <p className="hint">
                    We have no {BUILDER_NAMES[builder]} steps for this problem yet. These steps work on any site.
                </p>
            )}
            <ol>
                {steps.map((step, index) => (
                    <li key={index}>{step}</li>
                ))}
            </ol>

            {/* <details> is built into the browser. It opens and closes with the keyboard and works with screen readers, so I did not need any extra code. */}
            {item.elements.length > 0 && (
                <details>
                    <summary>Show where this is on the page</summary>
                    {item.affectedCount > item.elements.length && (
                        <p className="hint">
                            Showing {item.elements.length} of {item.affectedCount}.
                        </p>
                    )}
                    <ul className="element-list">
                        {item.elements.map((el, index) => (
                            <li key={index}>
                                {/* These come from other people's websites. React shows them as text only,
                                    so nothing in them can run. Never use dangerouslySetInnerHTML here. */}
                                <code>{el.snippet}</code>
                                <span className="selector">{el.selector}</span>
                            </li>
                        ))}
                    </ul>
                </details>
            )}

            {/* The technical details are kept out of the main text, for people who want them (the rule ID and the WCAG number). */}
            <details>
                <summary>Technical details</summary>
                <dl className="tech">
                    <dt>Rule</dt>
                    <dd>{item.ruleId}</dd>
                    <dt>WCAG criterion</dt>
                    <dd>{item.wcagCriterion || 'Not given'}</dd>
                    <dt>Impact</dt>
                    <dd>{item.impact}</dd>
                    <dt>Priority score</dt>
                    <dd>{item.score}</dd>
                </dl>
            </details>
        </article>
    );
}
