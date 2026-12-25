# Marrowbell

Prototype d'un jeu d'action vampirique gothique, dans l'esprit de *Blood Omen 2*, avec un univers original.
Héros : Sevran Vael. Histoire et direction artistique : [docs/LORE.md](docs/LORE.md) (en anglais).

![En jeu](docs/images/in_game.png)

## Jouer

Télécharge `dist/Marrowbell.html` et ouvre-le dans Chrome, Edge ou Firefox. Tout est dans ce seul fichier.

| Touche | Action |
|---|---|
| WASD, Shift | se déplacer, marcher (sur un clavier AZERTY : touches ZQSD) |
| Souris, molette | caméra, zoom |
| Clic gauche | combo de trois coups (le troisième décapite) |
| Espace | pas d'ombre |
| Q ou clic droit | lance de sang (sur AZERTY : touche A) |
| F | se nourrir |
| V | examiner le modèle et ses animations |
| P | qualité graphique : basse, moyenne, haute |
| O | compteur d'images par seconde |

## État actuel

C'est un prototype, pas un jeu fini. Points faibles connus :

- cheveux en rubans plats ;
- coups d'épée qui restent l'animation la moins réussie ;
- sangles, épaulière et bottes encore simples ;
- décor basique ;
- sons jamais écoutés (vérifiés seulement par analyse) ; la cloche est synthétisée ;
- testé uniquement dans un Chromium sans carte graphique : la fluidité réelle reste à vérifier.

## Reconstruire

- `src/` : modèles, textures et animations (Blender en module Python, `bpy` 5.3.1)
- `web/` : le jeu (three.js)
- `audio/`, `audio_src/` : les sons et leur script
- `out/` : fichiers `.blend` et `.glb`

Seulement le jeu (modèles déjà exportés) :

```sh
cd web && npm install && python3 build.py
```

Les modèles, après avoir cloné les dépendances dans `vendor/` :

```sh
git clone https://github.com/makehumancommunity/mpfb2 vendor/mpfb2
git clone https://github.com/meshula/cmu-mocap vendor/cmu-mocap
pip install bpy
sh src/all.sh && python src/anim.py sevran
```

`audio_src/build.py` demande en plus les paquets `0ad-data`, `flare`, `fluidsynth`, `fluid-soundfont-gm`,
et le contenu audio de 0 A.D. extrait dans `$SND/x/audio/`.

## Crédits et licences

- Corps de base, morphologies et squelette : MakeHuman / MPFB2 (données CC0)
- Capture de mouvement : CMU Graphics Lab Motion Capture Database (mocap.cs.cmu.edu)
- Sons : 0 A.D. (Wildfire Games) et Flare, **CC BY-SA 3.0** ; soundfont FluidR3 (MIT). Détails : [audio/CREDITS.txt](audio/CREDITS.txt)
- Polices : Cinzel et IM Fell English (SIL OFL)
- three.js (MIT)

*Blood Omen* et *Legacy of Kain* appartiennent à leurs détenteurs. Ce projet n'y est pas affilié et n'en reprend ni personnages ni univers.
