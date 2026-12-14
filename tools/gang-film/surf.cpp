// G5. Two underwater inserts. Build at the repo root with
// c++ -O3 -std=c++17 tools/gang-film/surf.cpp -o /tmp/rio-surf
// for shot in dive rise; do /tmp/rio-surf $shot | ffmpeg -v error -f rawvideo -s 960x540 -r 30 -pix_fmt rgb24 -i - -c:v libx264 -vf scale=768:432 -crf 24 -preset slow -pix_fmt yuv420p -movflags +faststart public/film/cutscenes/g5-$shot.mp4; done
#include <algorithm>
#include <cmath>
#include <cstdio>
#include <random>
using namespace std;
constexpr int W=960,H=540;
struct RGB{
  float r,g,b;
  RGB operator+(RGB a)const{return {r+a.r,g+a.g,b+a.b};}
  RGB operator*(float k)const{return {r*k,g*k,b*k};}
};
RGB pixels[H][W];
unsigned char output[H][W][3];
float sq(float t){return t*t;}
float sat(float t){return clamp(t,0.f,1.f);}
RGB mix(RGB a,RGB b,float t){return a*(1-sat(t))+b*sat(t);}
float noise(float x,float z,float t){
  return .43f*sinf(3.4f*z+x+t+1.2f*sinf(x*2-t))+.27f*sinf(x*5-z*2+2*t)
       +.17f*sinf(14*z+x*6+t*3)+.09f*sinf(29*z-14*x-t*4)+.04f*sinf(54*z+36*x+5*t);
}
int main(int argc,char** argv){
  const bool rise=argc>1&&argv[1][0]=='r';
  const int frames=rise?31:47;
  for(int f=0;f<frames;f++){
    const float t=float(f)/frames,depth=rise?2.3f-2*t*t:.36f+2.1f*(1-expf(-4*t)),pitch=rise?.2f+t*.95f:.65f-.49f*t;
    const float c=cosf(pitch),s=sinf(pitch),travel=rise?1.7f*t:t*1.5f;
    // Look up through a moving short chop. The patch of sky closes up at the critical angle.
    for(int j=0;j<H;j++)for(int i=0;i<W;i++){
      const float u=(i-W*.5f)/428,v=(H*.5f-j)/428,x=u,y=v*c+s,z=c-v*s;
      const float L=sqrtf(1+x*x+v*v),height=max(y,.04f),a=x*depth/height,b=z*depth/height+travel;
      const float w=noise(a,b,t*2.7f),q=noise(-b,a,t*2.4f);
      const float nx=x+.31f*w,nz=z+.25f*q;
      const float sun=expf(-8*(sq(nx-.36f*y)+sq(nz-.97f*y)))*sat(y*3);
      const float flash=expf(-170*(sq(nx-.36f*y)+sq(nz-.97f*y)))*sat(y*3);
      const float transmission=sat((y/L-.674f+.24f*w+.08f*q)*10);
      const float foam=sat((abs(w+.16f*q)-.52f)*3);
      const float shafts=atan2f(x-.36f*y,z-.97f*y);
      const float rays=sq(.53f+.34f*sinf(shafts*15+t*3+sinf(22*shafts-t))+.12f*sinf(shafts*91-t*4));
      RGB sea=mix({2,35,62},{4,146,159},y/L*.86f+.33f);
      const float surface=sat(y*3.8f);
      sea=sea+RGB{38,86,77}*(.45f*surface*(w+foam)+.42f*rays*sat(.84f+y*.36f));
      sea=mix(sea,{127,219,212},transmission*.76f);
      sea=sea+RGB{107,91,79}*sun+RGB{120,132,125}*flash;
      // The keel slides overhead as Léo looks back up. Taper the chines to a point at the bow.
      if(rise&&y>0){
        float dx=a+1.65f-1.12f*t,beam=1.17f*sat((5.4f-b)/2.7f);
        float silhouette=sat((beam-abs(dx)+.04f*w)*34);
        sea=mix(sea,RGB{3,31,44}+RGB{12,29,28}*(fabsf(dx)+.18f*q),silhouette*.94f);
      }
      pixels[j][i]=sea*(1-.125f*(sq(u)+sq(v)));
    }
    // Seeded billows of air. Project each rising bubble in 3D, then shade its sphere in screen space.
    mt19937 gen(1031);
    auto random=[&](){return float(gen())/float(gen.max());};
    for(int k=0;k<3900;k++){
      const float distance=6.f*(1-k/3900.f)+.25f+random()*.14f;
      const float r=.001f+.034f*powf(random(),6);
      const float x=(random()*2-1)*(k%4?1.5f:4.f)+.14f*sinf(distance*8+3*t);
      const float y=(random()-.52f)*5+depth+t*(.65f+21*r)-.85f;
      const float z=distance-travel*.35f;
      const float lens=428/(z*c+y*s);
      const float cx=W*.5f+x*lens,cy=H*.5f-(y*c-z*s)*lens,radius=r*lens;
      if(radius<.24f||lens>2600||cx< -radius||cx>W+radius||cy< -radius||cy>H+radius)continue;
      for(int j=max(0,int(cy-radius));j<min(H,int(cy+radius+1));j++)for(int i=max(0,int(cx-radius));i<min(W,int(cx+radius+1));i++){
        const float a=(i-cx)/radius,b=(j-cy)/radius,d=a*a+b*b;
        if(d>=1)continue;
        const float glint=expf(-20*(sq(a-.25f)+sq(b+.63f)));
        RGB& col=pixels[j][i];
        RGB refract=mix({1,45,63},col,sat(.68f-.57f*b));
        col=mix(col,mix(refract,{230,255,249},d*d*.9f+glint+b*.26f+.13f),sat(.94f-distance*.08f)*sat(radius+.12f));
      }
    }
    for(int j=0;j<H;j++)for(int i=0;i<W;i++){
      auto col=pixels[j][i];int k=0;
      for(float q:{col.r,col.g,col.b})output[j][i][k++]=clamp(q,0.f,255.f);
    }
    fwrite(output,sizeof(output),1,stdout);
  }
}
