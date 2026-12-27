//! The listening model, and the small one that decides about single sounds. The page computes the sound's bands (`src/lib/engine/mel.ts`)
//! and judges what was heard; only the models themselves, where nearly all of the time goes, run here.
use rten::{Model, NodeId, RunOptions, ThreadPool};
use rten_tensor::{NdTensor, prelude::*};
use std::{sync::Arc, thread::available_parallelism};

/// Frequency bands of each frame, and the sounds the model tells apart.
const BANDS: usize = 80;
const SOUNDS: usize = 43;
/// How many numbers the model has inside for each moment, the moments around a sound that are looked at, and the two distances to its neighbours
/// (`src/lib/engine/decide.ts`).
const INNER: usize = 192;
const MOMENTS: usize = 10;
const GAPS: usize = 2;
/// Bytes that are asked about each sound: the first come one by one, the distances as 32-bit floats.
const ASKED: usize = MOMENTS * INNER + GAPS * 4;

pub struct Ear {
    model: Model,
    mel: NodeId,
    way: NodeId,
    out: [NodeId; 2],
    decide: Model,
    around: NodeId,
    gaps: NodeId,
    said: NodeId,
    pool: Arc<ThreadPool>,
}

impl Ear {
    pub fn new(hears: Vec<u8>, decides: Vec<u8>) -> Result<Self, String> {
        let load = |file| Model::load(file).map_err(|e| e.to_string());
        let node = |model: &Model, name: &str| model.node_id(name).map_err(|e| e.to_string());
        let (model, decide) = (load(hears)?, load(decides)?);
        let (mel, way, out) = (
            node(&model, "mel")?,
            node(&model, "riwaya")?,
            [node(&model, "logprobs")?, node(&model, "inner")?],
        );
        let (around, gaps, said) = (
            node(&decide, "x")?,
            node(&decide, "g")?,
            node(&decide, "said")?,
        );
        // Half of what the processor offers: the rest is for the screen and for whatever else is running.
        let threads = available_parallelism()
            .map_or(2, |n| n.get() / 2)
            .clamp(1, 4);
        let ear = Self {
            model,
            mel,
            way,
            out,
            decide,
            around,
            gaps,
            said,
            pool: Arc::new(ThreadPool::with_num_threads(threads)),
        };
        ear.check()?;
        Ok(ear)
    }

    /// Takes the bands one after another, each with all its frames. Gives the log probability of every sound, for every second frame, and after
    /// all of these what the model has made of the sound inside.
    pub fn hear(&self, sound: Vec<f32>) -> Result<Vec<f32>, String> {
        let frames = sound.len() / BANDS;
        if frames == 0 || !sound.len().is_multiple_of(BANDS) {
            return Err(format!(
                "{} values are not whole frames of sound",
                sound.len()
            ));
        }
        let mel = NdTensor::from_data([1, BANDS, frames], sound);
        let hafs = NdTensor::from_data([1], vec![0i32]);
        let heard = self
            .model
            .run_n(
                vec![
                    (self.mel, mel.view().into()),
                    (self.way, hafs.view().into()),
                ],
                self.out,
                Some(self.options()),
            )
            .map_err(|e| e.to_string())?;
        let mut all = Vec::with_capacity(frames / 2 * (SOUNDS + INNER));
        for part in heard {
            all.extend(
                NdTensor::<f32, 3>::try_from(part)
                    .map_err(|_| "the model gave something else than numbers")?
                    .iter(),
            );
        }
        Ok(all)
    }

    /// Takes what was heard around each sound, for all of them, and then the distances. Gives the log probability of every sound there, and of none.
    pub fn decide(&self, asked: &[u8]) -> Result<Vec<f32>, String> {
        let n = asked.len() / ASKED;
        if n == 0 || !asked.len().is_multiple_of(ASKED) {
            return Err(format!("{} bytes are no question", asked.len()));
        }
        let (around, gaps) = asked.split_at(n * MOMENTS * INNER);
        let around = NdTensor::from_data(
            [n, MOMENTS, INNER],
            around.iter().map(|&b| b.cast_signed()).collect::<Vec<_>>(),
        );
        let gaps = NdTensor::from_data(
            [n, GAPS],
            gaps.as_chunks()
                .0
                .iter()
                .map(|&b| f32::from_le_bytes(b))
                .collect::<Vec<_>>(),
        );
        let [said] = self
            .decide
            .run_n(
                vec![
                    (self.around, around.view().into()),
                    (self.gaps, gaps.view().into()),
                ],
                [self.said],
                Some(self.options()),
            )
            .map_err(|e| e.to_string())?;
        Ok(NdTensor::<f32, 2>::try_from(said)
            .map_err(|_| "the model gave something else than numbers")?
            .to_vec())
    }

    fn options(&self) -> RunOptions {
        RunOptions::default().with_thread_pool(Some(self.pool.clone()))
    }

    /// Processors differ in how they multiply small numbers, and one kind once made nonsense of a model. So it hears a known
    /// sound first, and decides about some of it. When that goes wrong, the page listens with its own engine instead.
    fn check(&self) -> Result<(), String> {
        let (sound, want) = known();
        let heard = self.hear(sound)?;
        same(&heard[..want.len() * SOUNDS], SOUNDS, want)?;
        let known: &[u8] = include_bytes!("asked.bin");
        let (asked, want) = known.split_at(known.len() / (ASKED + 1) * ASKED);
        same(&self.decide(asked)?, SOUNDS + 1, want)
    }
}

/// Whether nearly all of the best answers are the known ones.
fn same(heard: &[f32], of: usize, want: &[u8]) -> Result<(), String> {
    let best = heard
        .chunks(of)
        .map(|p| (0..of).max_by(|&a, &b| p[a].total_cmp(&p[b])).unwrap_or(0) as u8);
    let right = best.zip(want).filter(|(a, b)| a == *b).count();
    if right * 100 >= want.len() * 95 {
        Ok(())
    } else {
        Err(format!(
            "only {right} of {} known sounds were heard",
            want.len()
        ))
    }
}

/// A made-up voice, nobody's recitation, and which sound is heard in each moment of it (made by `scripts/native-check.ts`):
/// the number of frames, the quietest and the loudest value, all values in 256 steps, and the sounds.
fn known() -> (Vec<f32>, &'static [u8]) {
    let file: &'static [u8] = include_bytes!("known.bin");
    let number =
        |at: usize| f32::from_le_bytes([file[at], file[at + 1], file[at + 2], file[at + 3]]);
    let (frames, low, high) = (number(0) as usize, number(4), number(8));
    let (sound, want) = file[12..].split_at(frames * BANDS);
    (
        sound
            .iter()
            .map(|&v| low + (high - low) * f32::from(v) / 255.0)
            .collect(),
        want,
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    /// The models that are shipped hear the known sound. `Ear::new` refuses to start otherwise.
    #[test]
    fn hears() {
        let file = |name| {
            std::fs::read(format!("{}/../public/{name}", env!("CARGO_MANIFEST_DIR"))).unwrap()
        };
        let ear = Ear::new(file(crate::MODELS[0]), file(crate::MODELS[1])).unwrap();
        assert!(ear.hear(vec![0.0; 79]).is_err());
        assert_eq!(
            ear.hear(vec![0.0; BANDS * 60]).unwrap().len(),
            30 * (SOUNDS + INNER)
        );
        assert!(ear.decide(&[0; ASKED - 1]).is_err());
        assert_eq!(ear.decide(&[0; ASKED * 5]).unwrap().len(), 5 * (SOUNDS + 1));
    }
}
