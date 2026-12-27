// The best way through the scores for a row of sounds (CTC); at[i] = the 20 ms where sound i is clearest. Costs are bytes, 12 for each unit of -log.
#include <stdint.h>
#include <stdlib.h>
#include <string.h>
int align(const uint8_t*q,int T,int V,const int*ids,int N,int cap,int*at,int*cost){
  int S=2*N+1; if(T<N)return 0; int*a=malloc(sizeof(int)*S*2),*c=a,*p=a+S; uint8_t*h=malloc((size_t)T*S); const int INF=1<<28;
  for(int s=0;s<S;s++)p[s]=INF; p[0]=q[0]<cap?q[0]:cap; p[1]=q[ids[0]]<cap?q[ids[0]]:cap; memset(h,0,S);
  for(int t=1;t<T;t++){ const uint8_t*r=q+(size_t)t*V; uint8_t*g=h+(size_t)t*S;
    for(int s=0;s<S;s++){ int b=p[s],w=0; if((s&1)&&p[s+1]<b){b=p[s+1];w=3;} if(s&&p[s-1]<b){b=p[s-1];w=1;} if((s&1)&&s>1&&ids[s/2]!=ids[s/2-1]&&p[s-2]<b){b=p[s-2];w=2;} int x=r[s&1?ids[s/2]:0]; c[s]=b+(x<cap?x:cap); g[s]=w; } int*z=p;p=c;c=z; }
  int s=p[S-1]<=p[S-2]?S-1:S-2; *cost=p[s]; int*best=malloc(sizeof(int)*N); for(int i=0;i<N;i++)best[i]=INF;
  for(int t=T-1;t>=0;t--){ if(s&1){ int i=s/2,x=q[(size_t)t*V+ids[i]]; if(x<best[i]){best[i]=x;at[i]=t;} } if(t){ int w=h[(size_t)t*S+s]; s=w==3?s+1:s-w; } }
  int ok=1; for(int i=0;i<N;i++)if(best[i]==INF)ok=0; free(a);free(h);free(best); return ok; }
