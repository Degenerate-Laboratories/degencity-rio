"""Prepare or render a review keyframe with Venice and preserve each paid revision."""
import argparse
import base64
from datetime import datetime, timezone
from decimal import Decimal
import fcntl
import hashlib
import io
import json
import os
from pathlib import Path
import re
import urllib.request
import urllib.error

from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parents[2]
ART = ROOT / 'artifacts/private-authoring/ending-concepts'
RECORD = ART / 'record.json'
MODEL = 'seedream-v5-5-edit'
API = 'https://api.venice.ai/api/v1/image/edit'
BASE_PRICE = Decimal('0.051')
# Reserve an extra input allowance even though the published single-input edit includes one.
ALLOWANCE = Decimal('0.062')

STYLE = (
    "Create ONE original, finished widescreen cinematic keyframe for the Brazilian narrative game DegenCity Rio. "
    "The supplied contact sheet is a visual reference library: translate the actual clothed game cast into a cohesive "
    "high-end film production painting, preserving their facial structure, skin tones, hair, build, garments, jewellery "
    "and the dog's exact breed, markings and size, as applicable. Use the location photo/render for architecture, "
    "space, and Rio's light. Make one full-bleed 16:9 composition with one clear instant, no reference grid, text, "
    "labels, logos, HUD, frame or watermark. Naturalistic Brazilian crime-drama cinematography, 35mm film texture, "
    "carefully painted faces and hands, motivated practical light, delicate shadow colour, restrained contrast. "
    "People are fictional adults. Every face should have a distinct expression and an eye line. "
)
SHOTS = {
    'deadline-party': (
        "Last frame of the DEADLINE ending. On a hillside community terrace at a small late-night favela party, "
        "the camera is among the guests. Chest-high 40mm camera, fixed medium-wide three-quarter view. Place Luana, "
        "in her party outfit, on the left third in the sharp mid-foreground, her face clear to camera. She has "
        "recognizable new botanical blackwork tattoos along one exposed arm. The heavy bald Tomé in his characteristic "
        "owl shirt and gold chains holds court to her right, with two other adult girlfriends who have their own styles, "
        "sharing a joke and passing a drink. Luana is now one of his girlfriends. She is part of the group, but her "
        "lips stay closed and her eyes are elsewhere; no tears or melodrama. Warm bulbs overhead, blue night through "
        "the gaps between the hillside houses, a little dancing behind them. Make it feel like a specific social moment "
        "among neighbors. The earlier death has already happened off screen. No Léo or dog in this shot."
    ),
    'ransom-party': (
        "Create the matched RANSOM ending variant of the supplied finished deadline-party frame. This is a continuity "
        "edit of the same film still. Lock framing, camera, guest identities, exact hairstyles and outfits, Luana's "
        "tattoos, seat and hand positions, decorations, skyline and palette to the source. Change only Luana's "
        "performance: as the woman beside her laughs, Luana's eyes crease in genuine amusement, she smiles openly and leans "
        "a little into the group beside Tomé. She chose to be here. The viewer cutting between the two endings should immediately "
        "notice the change in her face. Preserve photographic grain, sharp skin detail and natural hands."
    ),
    'rival-home': (
        "Last frame of the rival KILL branch. Return to the actual modest Santa Marta apartment in the reference. "
        "Wide interior from a low doorway on a quiet evening. Léo sits low by the sofa, turned toward three-quarter "
        "view, genuinely happy and caught laughing, both hands playing with his real dog Farofa. Farofa is animated "
        "and happy, muzzle up, weight leaning into him. Luana is clearly recognizable on the other side of the same "
        "room near the balcony light, home with them, unsmiling and emotionally withdrawn. Give her enough light and "
        "size to read her expression. A bare strip of tile between her and the pair does the emotional work. Warm "
        "table lamp on Léo, cool window on Luana, everyday furnishings matched to the reference. No embrace between "
        "the couple; no other people in the apartment."
    ),
    'police-cell': (
        "First half of the police ending's last visual juxtaposition. Léo in the actual game holding-cell set, "
        "sitting loosely against the wall at dog height, Farofa pressed into his side and awake. Make both the man "
        "and the dog clearly identifiable, together on the INSIDE of the cell. Léo's fingers are buried in Farofa's "
        "fur. Cooler, green-grey practical overhead light, worn skin, one narrow stripe of early daylight on the "
        "floor. A few soft out-of-focus bars at the edge of frame establish jail; both faces stay unobstructed. "
        "Camera close enough to feel their breathing. A quiet consequence after the arrest. No injuries or other cast."
    ),
    'police-yacht': (
        "The police ending's final countershot. A late-evening party on the deck of the fictional Maré Branca "
        "moored at Marina da Glória in Rio, using the actual yacht and cast in the reference. Medium group shot "
        "from the end of a low table; put the three recognizable faces in a triangle: Capitão Ferraz raising "
        "his glass, Luana laughing freely in her party outfit, Tomé relaxed beside her in his own owl-print shirt "
        "and gold. They share a private laugh. Amber cabin lights, dark bay, masts and the soft Rio skyline beyond. "
        "The party belongs to those three. Léo and Farofa are both in jail and absent from this deck. Resist a "
        "postcard aerial: the betrayal should be readable from the three faces in one intimate frame."
    )
}

SHOTS.update({
    'deadline-clock': "Final hour before the deadline. At blue dusk on this mapped Rio street, Léo stops beside his red motorbike and holds his phone to his ear. Close enough to read his expression as Nando calls. Warm lights come on at the kiosks behind him. A passing bus is already moving on. No one else on the call appears in frame. Time pressure without any visible clock text.",
    'deadline-arrival': "A fictional hillside home's courtyard after dark. Shoot from beside Léo near the kitchen door. Across the open yard, Tomé has arrived with two recognizable Corujas, one rider removing his helmet, the other waiting beside him. Tomé and Léo make eye contact. The camera catches the instant Léo realizes who has come for him. Character acting and the depth of the little yard carry the menace.",
    'deadline-flash': "The last image of Léo in a fictional courtyard. An instantaneous overwhelming pulse of white-gold movie light catches his familiar silhouette and the tile wall, his keys slipping from one hand. Keep his silhouette readable against the bright flare and the rest of the frame almost black. This single impression is the cut point into the music at the next party. No device, attacker, injury detail or weapon in frame.",
    'ransom-earn': "An open-world moment in Rio. On the curb in the mapped neighborhood from the reference, Léo counts a thick bundle of mixed fictional Brazilian reais against his red motorcycle seat. Market shutters and everyday street life beyond; broad daylight. Léo could have earned the money any number of ways. Candid three-quarter medium shot; no employer, package, robbery victim, instruction or quest marker.",
    'ransom-pay': "At Tomé’s fictional private house, Léo has placed the ransom envelope in Tomé’s hand. Freeze the moment Farofa slips free of the opened collar chain and trots straight past Tomé into Léo’s welcoming hands. Luana watches from the doorway. Frame low and wide enough for Farofa to be the central actor; capture the slack chain, dog in motion, Léo’s relieved face and Tomé’s still figure.",
    'ransom-speech': "Luana makes her decision at the fictional home. View across the edge of Léo’s shoulder, her face lit naturally and occupying the right third. She stands beside Tomé by choice, partway through a direct, level sentence to Léo. Farofa presses against Léo’s leg at the bottom of the frame. Leave the open doorway and the visible physical distance between the couple. No captions.",
    'rival-first-choice': "Just before Léo's first decision about Tomé. A tense three-person scene at the crew's fictional residence. Léo in the near left profile faces Tomé on the right, who stands very still. Luana, visible in the room behind them, has already started to move toward Léo. Tight horizontal composition based on eye lines with a pale wall and a door behind them. Stage the decision, without depicting an outcome.",
    'rival-last-choice': "Luana has just cried NO. Capture her stepping between Léo and Tomé in the same fictional room, one hand raised, her face full of alarm, with Léo hesitating. Léo has not acted a second time; both possible outcomes remain open. A shoulder-height reaction shot on Luana and Léo with Tomé in depth. Focus on the faces and hand; no impact, firing, injury or written choices.",
    'rival-spare-home': "The rival ending where Léo chose to spare Tomé. There are exactly two living subjects in this shot: Léo in his ordinary clothes and his own dog Farofa. Alone together at home in the real Santa Marta apartment set from the reference, Léo sits on the worn floor with his back leaning against the couch and rests his forehead against the dog's for a moment. The dog's tail curls across his bare ankle. An unoccupied chair and quiet doorway catch soft evening light. Make this hushed, affectionate and physically believable. Luana is elsewhere at Tomé’s pool party and must be completely absent from the frame, including reflections or photographs. The view is from the doorway; one simple shot, no split frame, no party insert.",
    'police-crossing': "Geographically accurate peaceful establishing shot of Rio's upper cable car crossing from Morro da Urca toward Pão de Açúcar. Build the mountain profiles and cable direction from the supplied landscape references: lush lower rounded Morro da Urca on one end, the recognizably taller, sheer rounded granite Sugarloaf on the other. Show both peaks and the hanging span visibly arriving at rock on BOTH ends. A passenger cabin hangs in the foreground and one far in the distance. Guanabara Bay and the urban shoreline beyond. Clear late afternoon haze and natural light. Camera across the line, composed for the real gap between mountains, no confrontation in this landscape shot.",
    'police-betrayal': "A close fictional cable-cabin interior set, distinct from documentary sightseeing shots. Léo has just understood Ferraz's betrayal. A fictional uniformed officer beside him holds a dark cloth; Ferraz and Luana share a sudden laugh. Farofa curls close to Léo’s leg. Weight the frame toward the faces and the break in trust, twilight visible as soft color through one window. No signage, station infrastructure, detailed equipment, procedures or injury.",
    'police-arrest': "Cut away to the game's fictional holding corridor. Léo and his loyal dog walk toward a warm patch of light at the far end. Their shapes are framed in an open doorway, a fictional officer ahead in soft focus. Wide low view from behind their shoulders and Farofa’s ears. Léo's hand reaches down toward the dog. Peeling wall paint, worn concrete, one overhead fluorescent. Quiet and emptied-out after the cabin.",
})
SHOTS.update({
    'rival-inherits': (
        "The day Léo inherits Tomé’s fictional hillside crew. Inside the familiar stucco office, a Coruja in local "
        "street clothes slides a heavy ring of keys across the boss's battered desk to Léo. Keep the gesture clear "
        "in the near foreground. Léo stands upright on the boss's side of the desk. Over his shoulder Luana thumbs "
        "through a stack of reais and looks through the doorway. The crew waits on the far side. Tomé is already "
        "dead and absent. Preserve the Rio cast and their distinct faces. An uneasy, quiet transfer of power."
    ),
    'rival-takeover': (
        "After Léo killed the friends who helped him, in the original rival crew's fictional meeting house. No act "
        "of violence is shown. Eye-level medium wide: Léo in a plain, expensive dark shirt, phone at his ear, stands "
        "alone under a single practical light. Two empty scuffed chairs where his friends sat occupy the near half "
        "of the room. Two distinct, invented crew emblems on the wall behind him, an owl and an abstract second "
        "device, quietly signal the new ownership. The other end of the call is offscreen. No other person in "
        "the room, no bodies and no lettering. His open expression makes the admission to Nando feel costly."
    ),
    'rival-chair': (
        "Final frame of an original Rio crime drama: a grand but lonely hillside mansion at night with open doors "
        "from the study to a tiled hot tub. ONE continuous wide composition, camera low enough to read the German "
        "shepherd's eyes. LEFT: Léo, recognizable in his dark shirt, sits alone and still in an oversized upholstered "
        "boss's chair. His hand hangs over the arm toward his dog. REAR RIGHT: Luana in a swimsuit sits in a bubbling "
        "hot tub, heavy gold necklace and earrings glinting. She admires the clasp of a new necklace. Wrapped gifts "
        "and open jewelry boxes line the DRY ledge around her. NEAR RIGHT: Farofa, the exact dog from the reference, "
        "sits dejected by his full metal food bowl, head down, ears drooped, looking away from Léo. An oversized "
        "luxury dog bed sits beside him visibly EMPTY. Give dog and chair the strongest silhouettes, keep Luana and "
        "the gifts legible across the room. Enough practical lamplight to see both faces, muted harbor lights beyond. "
        "All three occupy different depths with empty space between. Depict just the one dog. Original Rio interior."
    ),
})
PARTY_REVISIONS = {
    'deadline-party': (
        "NEW COMPOSITION: a crowded private pool party at the hillside HOME of Tomé, boss of the fictional Os Corujas in Rio. "
        "Wide 24 mm shot from the tiled pool edge at night. The large open-air turquoise SWIMMING POOL fills the bottom third, "
        "and its rippling illuminated surface runs diagonally into the center with the deep end, ladder and wet coping clearly in shot. "
        "A few adult guests swim and sit with bare feet in the water. Beyond the pool: the owner's sprawling lived-in brick-and-stucco house, "
        "open upstairs doors, rooftop water tanks, a balcony packed with adult dancers, a dense neighborhood of irregular red-brick homes against the hillside. "
        "Foreground left: tattooed Luana in her form-fitting teal night-out dress and gold pendant, close enough to see her guarded face. "
        "Foreground right: muscular heavy bald Tomé in his open owl-print shirt, sunglasses and gold. His actual Coruja crew celebrates around him "
        "in Rio streetwear: open patterned shirts, football jerseys, shorts, caps tilted back, arm tattoos and heavy chains. "
        "Tomé’s other adult girlfriends in bold leopard print and purple clubwear, hoops and colorful sandals pull a friend into the dance. "
        "A real baile funk in motion: a DJ at big stacked loudspeakers, a hand drummer and a dozen guests dancing under magenta and gold string lights, "
        "ice chests and plastic cups on wet tile. Luana watches rather than joining the joke; composed and withdrawn. Make the party feel loud and in full swing. "
        "Keep faces specific and clear. No posed group portrait, cocktail reception, dinner table, gallery ceiling, resort lobby or library."
    ),
    'ransom-party': SHOTS['ransom-party'] + " Keep the prominent illuminated outdoor swimming pool, house, crowd and dancing, as well as Luana’s visible arm tattoos.",
    'police-yacht': (
        "Reinvent this as a packed late-night baile funk on the open aft party deck of the Maré Branca yacht at Marina da Glória. "
        "Wide dynamic 24 mm from the aft quarter, just above deck level. The curved white hull, stainless rail, glowing wake ripples or dark water under it, "
        "cabin roof overhead and the masts and lights of the real Rio marina all make this unmistakably a boat. "
        "Nobody is seated. The space is a dance floor, not a dinner table; keep the open center of the deck. "
        "Luana with distinctive natural curls, teal evening dress and gold pendant is dancing mid-step, laughing into the action. "
        "Chief Ferraz in his recognizable fictional police uniform has slung a celebratory arm around Tomé in the owl shirt and gold chains. "
        "Two more clearly uniformed fictional corrupt officers from Ferraz’s crew have loosened their collars and are dancing with Tomé's tattooed crew and adult partygoers. "
        "The chief and the gang boss sharing the spotlight makes the crooked alliance unmistakable. A DJ works two decks up on the flybridge, "
        "a percussionist beside an active speaker stack, ten to fifteen visibly adult guests in stylish Brazilian nightlife clothes, "
        "hands in the air, a couple dancing across the frame, ice bucket on an engine hatch. Different ages and real faces, brief motion blur in the dancers, "
        "sharp recognition on Ferraz, Luana and Tomé. Blue water reflections sliding across the hull, amber and rose deck lights. "
        "No official police logos, weapons, dinner-table focal point, empty reception, Léo or dog."
    ),
}

RANSOM_EXPRESSION = (
    "Make just one small localized change to the single supplied film still. The existing woman at the extreme "
    "left edge of frame in the teal dress is Luana. Change her facial expression in place: the corners of her "
    "mouth lift in a joyful open smile, her eyes crinkle. Keep her head in exactly its present position. She is "
    "the ONLY woman in teal and appears exactly once. Leave the space immediately to her right open, showing the "
    "water. Keep the existing people and their number, wardrobe, hands, poses, lighting, house, dance floor and "
    "camera framing exactly as photographed. One continuous widescreen image with no text."
)

def digest(data):
    return hashlib.sha256(data).hexdigest()

def now():
    return datetime.now(timezone.utc).isoformat(timespec='seconds')

def write_json(path, data):
    temp = path.with_suffix('.tmp')
    temp.write_text(json.dumps(data, indent=2, ensure_ascii=False) + '\n')
    temp.replace(path)

def credential(path):
    value = os.environ.get('VENICE_API_KEY', '').strip()
    if not value and path:
        match = re.search(r'^\s*(?:export\s+)?VENICE_API_KEY\s*=\s*(.+)$', path.read_text(), re.M)
        if match:
            value = match[1].strip().strip('"').strip("'")
    if not value:
        raise SystemExit('Venice credential unavailable')
    return value

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('scene', choices=SHOTS)
    parser.add_argument('--render', action='store_true')
    parser.add_argument('--key-file', type=Path)
    parser.add_argument('--cap', type=Decimal)
    parser.add_argument('--revision', type=int, choices=(1, 2, 3), default=1)
    args = parser.parse_args()
    scene = args.scene
    ART.mkdir(parents=True, exist_ok=True)
    # Serialize reservation and publication. An interrupted paid request remains reserved.
    with (ART / '.render.lock').open('a+') as lock:
        fcntl.flock(lock.fileno(), fcntl.LOCK_EX)
        records = json.loads(RECORD.read_text()) if RECORD.exists() else {}
        old = records.get(scene, {})
        if old.get('status') == 'ready' and old.get('revision',1) >= args.revision:
            print(scene, 'already ready');return
        if args.revision == 2 and scene not in PARTY_REVISIONS:
            raise SystemExit('No requested revision brief for this scene.')
        if args.revision == 3 and scene != 'ransom-party':
            raise SystemExit('The expression correction applies only to the ransom party.')
        all_refs = json.loads((ART / 'refs/manifest.json').read_text())
        source = all_refs.get('scenes', all_refs)[scene]
        suffix = '-pool' if scene in ('deadline-party','ransom-party') else '-party'
        ref = ART / 'refs' / (scene + (suffix if args.revision==2 else '') + '.jpg')
        if scene == 'ransom-party':
            ref = ART / 'images/deadline-party.webp'
            parent = records.get('deadline-party', {})
            if parent.get('status') != 'ready' or parent.get('revision',1) != min(args.revision, 2):
                raise SystemExit('First review and publish the matching deadline frame.')
        inputs = ref.read_bytes()
        brief = PARTY_REVISIONS[scene] if args.revision == 2 else SHOTS[scene]
        prompt = STYLE + brief
        if scene == 'ransom-party':
            prompt = brief + ' Single full-bleed 16:9 final keyframe, no typography.'
            if args.revision == 3:
                prompt = RANSOM_EXPRESSION
        entry = {'service':'Venice','model':MODEL,'scene':scene,'revision':args.revision,'prompt':prompt,'resolution':'2K','aspect_ratio':'16:9',
                 'endpoint':API,'cast':source['cast'],'location':source['location'],
                 'reference':str(ref.relative_to(ROOT)), 'referenceSha256':digest(inputs),
                 'sourceRecord':source,'usage':'Owner-requested private ending review art, based on project cast and set references.',
                 'terms':'https://venice.ai/legal/tos','listedUnitUSD':str(BASE_PRICE)}
        if not args.render:
            print(json.dumps(entry, ensure_ascii=False));return
        if args.cap is None:
            raise SystemExit('Supply the approved spending cap with --cap.')
        ledger_path = ART/'requests.json'
        ledger = json.loads(ledger_path.read_text()) if ledger_path.exists() else list(records.values())
        if any(v['scene']==scene and v.get('revision',1)==args.revision for v in ledger):
            raise SystemExit('Previous request may have been charged. Check it before sending another.')
        used = sum(Decimal(v.get('reservedUSD','0')) for v in ledger)
        if used + ALLOWANCE > args.cap:
            raise SystemExit('Request would exceed the approved cap.')
        key = credential(args.key_file)
        payload = {'model':MODEL,'prompt':prompt,'image':base64.b64encode(inputs).decode(),'aspect_ratio':'16:9',
                   'resolution':'2K','output_format':'webp','enhance_prompt':False}
        request = urllib.request.Request(API,json.dumps(payload).encode(),
                    headers={'Authorization':'Bearer '+key,'Content-Type':'application/json','User-Agent':'DegenCity-Rio/ending-concepts'})
        entry.update(status='requested',requested=now(),reservedUSD=str(ALLOWANCE))
        ledger.append(entry)
        write_json(ledger_path,ledger)
        raw_dir=ART/'originals';raw_dir.mkdir(exist_ok=True)
        try:
            with urllib.request.urlopen(request,timeout=250) as reply:
                raw=reply.read()
                entry['requestId']=reply.headers.get('x-request-id','')
                entry['providerHeaders']={k:v for k,v in reply.headers.items() if k.lower() in ('x-venice-balance-deduction-usd','x-venice-balance-deduction-diem','content-type','x-venice-model')}
        except urllib.error.HTTPError as error:
            entry.update(status='check-billing',error=f'HTTP {error.code}')
            write_json(ledger_path,ledger)
            raise SystemExit(f'{scene}: Venice returned HTTP {error.code}. No automatic retry.')
        raw_path=raw_dir/(scene+'-v'+str(args.revision)+'.image')
        raw_path.write_bytes(raw)
        entry.update(status='received',originalSha256=digest(raw),original=str(raw_path.relative_to(ROOT)))
        write_json(ledger_path,ledger)
        with Image.open(io.BytesIO(raw)) as im:
            im.load();frame=ImageOps.exif_transpose(im).convert('RGB')
            if frame.width < 900 or frame.width/frame.height < 1.45:
                raise SystemExit('Unexpected output framing. Raw file saved for review.')
            folder=ART/'images';folder.mkdir(exist_ok=True)
            target=folder/(scene+'.webp')
            temp=target.with_suffix('.partial')
            if im.format=='WEBP':
                temp.write_bytes(raw)
            else:
                frame.save(temp,'WEBP',quality=94,method=5)
            temp.replace(target)
            entry.update(size=list(frame.size),sha256=digest(target.read_bytes()),output=str(target.relative_to(ROOT)),
                         status='ready',completed=now())
        records[scene]=entry
        write_json(ledger_path,ledger)
        write_json(RECORD,records)
        print(scene,entry['size'],entry['status'],entry['providerHeaders'])
if __name__ == '__main__':
    main()
