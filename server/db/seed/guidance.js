// ---------------------------------------------------------------
// Guidance entries for the six most common failure types (FR-08),
// plus one for select-name (drop-down lists) and one fallback entry for every other rule. That is 8 rows in total.
// ruleId is the axe-core rule ID, and it has to match exactly.
//
// Writing rules every entry has to follow (NFR-05):
//   1. Short sentences (no more than 20 words).
//   2. Active verbs ("Click Save", not "The setting should be saved").
//   3. Name the click or edit action.
//   4. Name the people affected.
//   5. No WCAG numbers in the main text.
//
// barrierWeight and effortBand are my own starting values (Section 4.4.4):
//   1.50 = blocks access, 1.25 = makes content hard to read, 1.00 = structure and navigation.
//
// What each field is used for:
//   ruleId        which axe-core rule this entry explains
//   title         the short heading on the problem card
//   whatIsWrong   what the problem is, in simple words
//   whoItAffects  the people who are held back by it
//   fixSteps      numbered steps that work on any site
//   builderNotes  replacement steps for Wix, Squarespace and WordPress, or null if the steps are the same
//   effortBand    how much work the fix is: low, medium or high
//   barrierWeight how badly it blocks people, used in the priority score
// ---------------------------------------------------------------

const guidanceEntries = [
    {
        ruleId: 'image-alt',
        title: 'Pictures need a short description',
        whatIsWrong:
            'Some pictures on your page have no text description. Screen readers cannot say what the picture shows.',
        whoItAffects:
            'People who are blind or have low vision and use a screen reader. Anyone whose pictures fail to load.',
        fixSteps: [
            'Find each picture the report lists.',
            'Decide if the picture adds meaning or is only for decoration.',
            'If it adds meaning, write one short sentence that says what it shows.',
            'If it is only decoration, mark it as decorative.',
            'Save and publish the page.',
        ],
        builderNotes: {
            wix: [
                'Click the picture in the editor.',
                'Click Settings.',
                "Type your description in the box called What's the image about?",
                'Publish your site.',
            ],
            squarespace: [
                'Click the image block, then click Edit.',
                'Find the alt text box and type your description.',
                'Click Save.',
            ],
            wordpress: [
                'Click the Image block in the editor.',
                'In the right-hand panel, find Alternative text.',
                'Type your description. Tick the decorative option if the picture is only for looks.',
                'Click Update.',
            ],
        },
        effortBand: 'low',
        barrierWeight: 1.5,
    },
    {
        ruleId: 'label',
        title: 'Form fields need a label',
        whatIsWrong: 'Some form fields have no label. Screen readers cannot tell people what to type in the box.',
        whoItAffects:
            'People who use a screen reader or voice control. Anyone who finds an unlabelled box hard to understand.',
        fixSteps: [
            'Find each form field the report lists.',
            'Add a visible label next to the field, such as Email or Phone number.',
            'Do not rely on the grey hint text inside the box. It disappears when people start typing.',
            'Save and publish the page.',
        ],
        builderNotes: {
            wix: [
                'Click the form field.',
                'Open its Settings.',
                'Make sure the label is switched on and has words in it.',
            ],
            squarespace: [
                'Click the form block, then click Edit.',
                'Click the field.',
                'Type the label text and make sure the label is not hidden.',
            ],
            wordpress: [
                'Open your form in the form plugin you use.',
                'Click the field.',
                'Fill in its Label box and save the form.',
            ],
        },
        effortBand: 'low',
        barrierWeight: 1.5,
    },
    {
        ruleId: 'color-contrast',
        title: 'Text is hard to read against its background',
        whatIsWrong:
            'Some text is too light against the background colour. It is hard to read, especially in bright light.',
        whoItAffects:
            'People with low vision or colour blindness, older people, and anyone reading on a phone outdoors.',
        fixSteps: [
            'Find the text the report lists.',
            'Make the text darker or make the background lighter. Dark grey on white is a safe choice.',
            'Check your new colours with a free tool such as the WebAIM Contrast Checker.',
            'Aim for a ratio of at least 4.5 to 1 for normal text and 3 to 1 for large text.',
            'Save and publish the page.',
        ],
        builderNotes: {
            wix: ['Click the text.', 'Open the text settings and click the colour box.', 'Choose a darker colour.'],
            squarespace: [
                'Click Site Styles.',
                'Open Colors.',
                'Change the colour used for the text or the background.',
            ],
            wordpress: [
                'Go to Appearance, then Editor, then Styles, then Colors.',
                'If your theme has no Editor, go to Appearance, then Customize, then Colors.',
                'Choose a darker text colour or a lighter background.',
            ],
        },
        effortBand: 'medium',
        barrierWeight: 1.25,
    },
    {
        ruleId: 'link-name',
        title: 'Links need words',
        whatIsWrong: 'Some links have no words. A screen reader says only "link" and gives no clue where it goes.',
        whoItAffects:
            'People who use a screen reader or voice control. Anyone who uses a list of links to find their way.',
        fixSteps: [
            'Find each link the report lists. Most are pictures or icons, such as a social media icon.',
            'Add words that say where the link goes, such as Facebook page or Contact us.',
            'If the link is a picture, describe the destination in the picture description.',
            'Save and publish the page.',
        ],
        builderNotes: null, // the steps are the same in every builder
        effortBand: 'low',
        barrierWeight: 1.5,
    },
    {
        ruleId: 'button-name',
        title: 'Buttons need words',
        whatIsWrong:
            'Some buttons have no words. A screen reader says only "button", so people cannot tell what it does.',
        whoItAffects: 'People who use a screen reader or voice control. Anyone who cannot see an icon clearly.',
        fixSteps: [
            'Find each button the report lists. Most are icon buttons, such as a menu or search icon.',
            'Add visible words to the button, or add a short description such as Open menu.',
            'Save and publish the page.',
        ],
        builderNotes: null,
        effortBand: 'low',
        barrierWeight: 1.5,
    },
    {
        ruleId: 'html-has-lang',
        title: 'Your page needs a language',
        whatIsWrong:
            'Your page does not say what language it is written in. Screen readers may read it with the wrong accent.',
        whoItAffects: 'People who use a screen reader. People who use translation tools.',
        fixSteps: [
            'Open the settings of your site.',
            'Set the site language to English or to the language your page uses.',
            'Save and publish the page.',
        ],
        builderNotes: {
            wix: ['Open your site dashboard.', 'Click Settings, then Language & Region.', 'Choose your site language.'],
            squarespace: ['Open Settings.', 'Click Language & Region.', 'Choose your language and save.'],
            wordpress: [
                'Go to Settings, then General.',
                'Find Site Language.',
                'Choose your language and click Save Changes.',
            ],
        },
        effortBand: 'low',
        barrierWeight: 1.25,
    },
    {
        // Added after the first scans of the W3C demo site. A drop-down list with no label hides
        // what the list is for, the same barrier as the label rule, so it gets the same weight (1.5).
        // The builder steps are left out (null) because I have not checked them in each editor yet.
        ruleId: 'select-name',
        title: 'Drop-down lists need a label',
        whatIsWrong: 'Some drop-down lists have no label. A screen reader cannot say what the list is for.',
        whoItAffects: 'People who use a screen reader. People who use voice control to click things by name.',
        fixSteps: [
            'Find each drop-down list the report lists.',
            'Add a short label that says what the list is for, such as Country.',
            'Make sure people can see the label next to the list, or add it in the field settings.',
            'Save and publish the page.',
        ],
        builderNotes: null,
        effortBand: 'low',
        barrierWeight: 1.5,
    },
    {
        // The fallback is used for every rule that has no entry above.
        ruleId: 'fallback',
        title: 'This page has an accessibility problem',
        whatIsWrong: 'AccessLens found a problem that it does not have simple steps for yet.',
        whoItAffects:
            'People who use screen readers, keyboards or other assistive tools may find this part of your page hard to use.',
        fixSteps: [
            'Read the technical description under this card. It names the rule and the parts of your page that fail.',
            'Send this report to the person who built your site and ask them to fix it.',
            'Scan the page again after the fix to check the problem is gone.',
        ],
        builderNotes: null,
        effortBand: 'medium',
        barrierWeight: 1.0,
    },
];

module.exports = { guidanceEntries };
