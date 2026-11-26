const MAX_LABEL = 80;
export const LITERATURE_FIELDS = [
    {
        id: 'philosophy',
        label: 'Philosophy',
        subfields: [
            { id: 'metaphysics', label: 'Metaphysics' },
            { id: 'epistemology', label: 'Epistemology' },
            { id: 'ethics', label: 'Ethics' },
            { id: 'philosophy-of-mind', label: 'Philosophy of mind' },
            { id: 'philosophy-of-science', label: 'Philosophy of science' },
            { id: 'philosophy-of-physics', label: 'Philosophy of physics' },
            { id: 'logic', label: 'Logic' },
            { id: 'political-philosophy', label: 'Political philosophy' },
            { id: 'aesthetics', label: 'Aesthetics' },
            { id: 'phenomenology', label: 'Phenomenology' },
        ],
    },
    {
        id: 'theology',
        label: 'Theology',
        subfields: [
            { id: 'christianity', label: 'Christianity' },
            { id: 'judaism', label: 'Judaism' },
            { id: 'islam', label: 'Islam' },
            { id: 'hinduism', label: 'Hinduism' },
            { id: 'buddhism', label: 'Buddhism' },
            { id: 'biblical-studies', label: 'Biblical studies' },
            { id: 'systematic-theology', label: 'Systematic theology' },
            { id: 'philosophical-theology', label: 'Philosophical theology' },
        ],
    },
    {
        id: 'physics',
        label: 'Physics',
        subfields: [
            { id: 'theoretical-physics', label: 'Theoretical physics' },
            { id: 'quantum-physics', label: 'Quantum physics' },
            { id: 'particle-physics', label: 'Particle physics' },
            { id: 'cosmology', label: 'Cosmology' },
            { id: 'relativity', label: 'Relativity' },
            { id: 'condensed-matter', label: 'Condensed matter' },
            { id: 'classical-mechanics', label: 'Classical mechanics' },
            { id: 'statistical-mechanics', label: 'Statistical mechanics' },
        ],
    },
    {
        id: 'mathematics',
        label: 'Mathematics',
        subfields: [
            { id: 'algebra', label: 'Algebra' },
            { id: 'analysis', label: 'Analysis' },
            { id: 'geometry', label: 'Geometry' },
            { id: 'topology', label: 'Topology' },
            { id: 'number-theory', label: 'Number theory' },
            { id: 'logic-and-foundations', label: 'Logic and foundations' },
            { id: 'probability', label: 'Probability' },
            { id: 'applied-mathematics', label: 'Applied mathematics' },
        ],
    },
    {
        id: 'computer-science',
        label: 'Computer science',
        subfields: [
            { id: 'algorithms', label: 'Algorithms' },
            { id: 'artificial-intelligence', label: 'Artificial intelligence' },
            { id: 'programming-languages', label: 'Programming languages' },
            { id: 'computer-systems', label: 'Systems' },
            { id: 'human-computer-interaction', label: 'Human-computer interaction' },
            { id: 'theory-of-computation', label: 'Theory of computation' },
            { id: 'databases', label: 'Databases' },
            { id: 'security', label: 'Security' },
        ],
    },
    {
        id: 'science',
        label: 'Science',
        subfields: [
            { id: 'physics', label: 'Physics' },
            { id: 'chemistry', label: 'Chemistry' },
            { id: 'biology', label: 'Biology' },
            { id: 'astronomy', label: 'Astronomy' },
            { id: 'earth-science', label: 'Earth science' },
            { id: 'environmental-science', label: 'Environmental science' },
        ],
    },
    {
        id: 'biology',
        label: 'Biology',
        subfields: [
            { id: 'molecular-biology', label: 'Molecular biology' },
            { id: 'genetics', label: 'Genetics' },
            { id: 'evolutionary-biology', label: 'Evolutionary biology' },
            { id: 'ecology', label: 'Ecology' },
            { id: 'neuroscience', label: 'Neuroscience' },
            { id: 'cell-biology', label: 'Cell biology' },
            { id: 'microbiology', label: 'Microbiology' },
            { id: 'physiology', label: 'Physiology' },
        ],
    },
    {
        id: 'chemistry',
        label: 'Chemistry',
        subfields: [
            { id: 'organic-chemistry', label: 'Organic chemistry' },
            { id: 'inorganic-chemistry', label: 'Inorganic chemistry' },
            { id: 'physical-chemistry', label: 'Physical chemistry' },
            { id: 'biochemistry', label: 'Biochemistry' },
            { id: 'analytical-chemistry', label: 'Analytical chemistry' },
            { id: 'materials-chemistry', label: 'Materials chemistry' },
        ],
    },
    {
        id: 'medicine',
        label: 'Medicine',
        subfields: [
            { id: 'clinical-medicine', label: 'Clinical medicine' },
            { id: 'public-health', label: 'Public health' },
            { id: 'epidemiology', label: 'Epidemiology' },
            { id: 'pharmacology', label: 'Pharmacology' },
            { id: 'immunology', label: 'Immunology' },
            { id: 'neurology', label: 'Neurology' },
            { id: 'psychiatry', label: 'Psychiatry' },
        ],
    },
    {
        id: 'psychology',
        label: 'Psychology',
        subfields: [
            { id: 'cognitive-psychology', label: 'Cognitive psychology' },
            { id: 'clinical-psychology', label: 'Clinical psychology' },
            { id: 'social-psychology', label: 'Social psychology' },
            { id: 'developmental-psychology', label: 'Developmental psychology' },
            { id: 'behavioral-neuroscience', label: 'Behavioral neuroscience' },
            { id: 'personality', label: 'Personality' },
        ],
    },
    {
        id: 'economics',
        label: 'Economics',
        subfields: [
            { id: 'microeconomics', label: 'Microeconomics' },
            { id: 'macroeconomics', label: 'Macroeconomics' },
            { id: 'econometrics', label: 'Econometrics' },
            { id: 'behavioral-economics', label: 'Behavioral economics' },
            { id: 'development-economics', label: 'Development economics' },
            { id: 'economic-history', label: 'Economic history' },
        ],
    },
    {
        id: 'history',
        label: 'History',
        subfields: [
            { id: 'ancient-history', label: 'Ancient history' },
            { id: 'medieval-history', label: 'Medieval history' },
            { id: 'early-modern-history', label: 'Early modern history' },
            { id: 'modern-history', label: 'Modern history' },
            { id: 'intellectual-history', label: 'Intellectual history' },
            { id: 'history-of-science', label: 'History of science' },
            { id: 'global-history', label: 'Global history' },
        ],
    },
    {
        id: 'literature',
        label: 'Literature',
        subfields: [
            { id: 'literary-theory', label: 'Literary theory' },
            { id: 'comparative-literature', label: 'Comparative literature' },
            { id: 'poetry', label: 'Poetry' },
            { id: 'narrative', label: 'Narrative' },
            { id: 'classical-literature', label: 'Classical literature' },
            { id: 'modern-literature', label: 'Modern literature' },
        ],
    },
    {
        id: 'linguistics',
        label: 'Linguistics',
        subfields: [
            { id: 'syntax', label: 'Syntax' },
            { id: 'semantics', label: 'Semantics' },
            { id: 'phonology', label: 'Phonology' },
            { id: 'historical-linguistics', label: 'Historical linguistics' },
            { id: 'sociolinguistics', label: 'Sociolinguistics' },
            { id: 'psycholinguistics', label: 'Psycholinguistics' },
        ],
    },
    {
        id: 'law',
        label: 'Law',
        subfields: [
            { id: 'jurisprudence', label: 'Jurisprudence' },
            { id: 'constitutional-law', label: 'Constitutional law' },
            { id: 'international-law', label: 'International law' },
            { id: 'criminal-law', label: 'Criminal law' },
            { id: 'legal-history', label: 'Legal history' },
            { id: 'private-law', label: 'Private law' },
        ],
    },
    {
        id: 'sociology',
        label: 'Sociology',
        subfields: [
            { id: 'social-theory', label: 'Social theory' },
            { id: 'inequality', label: 'Inequality' },
            { id: 'culture', label: 'Culture' },
            { id: 'organizations', label: 'Organizations' },
            { id: 'demography', label: 'Demography' },
            { id: 'urban-sociology', label: 'Urban sociology' },
        ],
    },
    {
        id: 'anthropology',
        label: 'Anthropology',
        subfields: [
            { id: 'cultural-anthropology', label: 'Cultural anthropology' },
            { id: 'archaeology', label: 'Archaeology' },
            { id: 'linguistic-anthropology', label: 'Linguistic anthropology' },
            { id: 'biological-anthropology', label: 'Biological anthropology' },
            { id: 'ethnography', label: 'Ethnography' },
        ],
    },
    {
        id: 'political-science',
        label: 'Political science',
        subfields: [
            { id: 'political-theory', label: 'Political theory' },
            { id: 'comparative-politics', label: 'Comparative politics' },
            { id: 'international-relations', label: 'International relations' },
            { id: 'public-policy', label: 'Public policy' },
            { id: 'political-economy', label: 'Political economy' },
        ],
    },
    {
        id: 'arts',
        label: 'Arts',
        subfields: [
            { id: 'art-history', label: 'Art history' },
            { id: 'visual-art', label: 'Visual art' },
            { id: 'music', label: 'Music' },
            { id: 'film', label: 'Film' },
            { id: 'architecture', label: 'Architecture' },
            { id: 'performance', label: 'Performance' },
        ],
    },
    {
        id: 'education',
        label: 'Education',
        subfields: [
            { id: 'learning-sciences', label: 'Learning sciences' },
            { id: 'curriculum', label: 'Curriculum' },
            { id: 'higher-education', label: 'Higher education' },
            { id: 'philosophy-of-education', label: 'Philosophy of education' },
            { id: 'educational-psychology', label: 'Educational psychology' },
        ],
    },
    {
        id: 'engineering',
        label: 'Engineering',
        subfields: [
            { id: 'electrical-engineering', label: 'Electrical engineering' },
            { id: 'mechanical-engineering', label: 'Mechanical engineering' },
            { id: 'civil-engineering', label: 'Civil engineering' },
            { id: 'chemical-engineering', label: 'Chemical engineering' },
            { id: 'materials-science', label: 'Materials science' },
            { id: 'biomedical-engineering', label: 'Biomedical engineering' },
        ],
    },
];
export function cleanLiteratureLabel(value) {
    return value.trim().replace(/\s+/g, ' ').slice(0, MAX_LABEL);
}
export function literatureCustomId(label) {
    const slug = cleanLiteratureLabel(label)
        .toLowerCase()
        .normalize('NFKD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 60);
    return `custom:${slug || 'field'}`;
}
export function literatureScopeNames(scope) {
    const field = LITERATURE_FIELDS.find((entry) => entry.id === scope.fieldId);
    const subfield = field?.subfields.find((entry) => entry.id === scope.subfieldId);
    const fieldName = field?.label ?? cleanLiteratureLabel(scope.fieldLabel ?? '');
    const subfieldName = subfield?.label ?? cleanLiteratureLabel(scope.subfieldLabel ?? '');
    if (!fieldName || !subfieldName)
        return null;
    return { field: fieldName, subfield: subfieldName };
}
export function literatureScopeLabel(scope) {
    const names = literatureScopeNames(scope);
    if (!names)
        return null;
    return `${names.field} · ${names.subfield}`;
}
/** Build a scope from typed names. Exact built-in names reuse their ids. */
export function scopeFromLabels(fieldText, subfieldText) {
    const fieldLabel = cleanLiteratureLabel(fieldText);
    const subfieldLabel = cleanLiteratureLabel(subfieldText);
    if (fieldLabel.length < 2 || subfieldLabel.length < 2)
        return null;
    const field = LITERATURE_FIELDS.find((entry) => entry.label.toLowerCase() === fieldLabel.toLowerCase());
    if (field) {
        const subfield = field.subfields.find((entry) => entry.label.toLowerCase() === subfieldLabel.toLowerCase());
        if (subfield)
            return { fieldId: field.id, subfieldId: subfield.id };
        return {
            fieldId: field.id,
            subfieldId: literatureCustomId(subfieldLabel),
            subfieldLabel,
        };
    }
    return {
        fieldId: literatureCustomId(fieldLabel),
        subfieldId: literatureCustomId(subfieldLabel),
        fieldLabel,
        subfieldLabel,
    };
}
export function literatureScopePhrase(scopes) {
    return scopes
        .map((scope) => literatureScopeLabel(scope))
        .filter((label) => Boolean(label))
        .join('; ');
}
/** Terms appended to an OpenAlex search so the question stays inside the chosen fields. */
export function literatureSearchQuery(question, scopes) {
    const terms = scopes
        .map((scope) => {
        const names = literatureScopeNames(scope);
        if (!names)
            return '';
        return `${names.field} ${names.subfield}`;
    })
        .filter(Boolean)
        .join(' ');
    if (!terms)
        return question;
    return `${question} ${terms}`;
}
export function normalizeLiteratureScopes(value) {
    if (!Array.isArray(value))
        return [];
    const seen = new Set();
    const scopes = [];
    for (const item of value) {
        if (!item || typeof item !== 'object')
            continue;
        const fieldId = item.fieldId;
        const subfieldId = item.subfieldId;
        if (typeof fieldId !== 'string' || typeof subfieldId !== 'string')
            continue;
        if (!fieldId || !subfieldId || fieldId.length > 80 || subfieldId.length > 80)
            continue;
        const fieldLabel = cleanLiteratureLabel(typeof item.fieldLabel === 'string'
            ? (item.fieldLabel)
            : '');
        const subfieldLabel = cleanLiteratureLabel(typeof item.subfieldLabel === 'string'
            ? (item.subfieldLabel)
            : '');
        const field = LITERATURE_FIELDS.find((entry) => entry.id === fieldId);
        const knownSubfield = field?.subfields.find((entry) => entry.id === subfieldId);
        let scope = null;
        if (field && knownSubfield) {
            scope = { fieldId: field.id, subfieldId: knownSubfield.id };
        }
        else if (field && subfieldLabel.length >= 2) {
            scope = { fieldId: field.id, subfieldId, subfieldLabel };
        }
        else if (fieldLabel.length >= 2 && subfieldLabel.length >= 2) {
            scope = { fieldId, subfieldId, fieldLabel, subfieldLabel };
        }
        if (!scope)
            continue;
        const key = `${scope.fieldId}:${scope.subfieldId}`;
        if (seen.has(key))
            continue;
        seen.add(key);
        scopes.push(scope);
    }
    return scopes;
}
