import { writeFileSync } from 'node:fs'
import { guideStamp } from './guide-stamp'

// Run only once both the tutorial and issue walkthroughs have passed.
writeFileSync('docs/screens/guide.sha256', guideStamp())
